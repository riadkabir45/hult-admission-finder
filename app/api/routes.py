"""API routers: form config, match, results, universities, stories."""
import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.api.auth import optional_user
from app.db import get_db
from app.engines.matching import match as run_match
from app.models import FormOption, FormField, FormStep, MentorStory, MatchSession, University, User

router = APIRouter(prefix="/api")


# ── Dynamic form config ──────────────────────────────────────────────
@router.get("/form/config")
def form_config(db=Depends(get_db)):
    steps = []
    for step in db.query(FormStep).order_by(FormStep.step_id).all():
        fields = []
        for f in db.query(FormField).filter(FormField.step_id == step.step_id)\
                .order_by(FormField.field_id).all():
            options = []
            for o in db.query(FormOption).filter(FormOption.field_id == f.field_id)\
                    .order_by(FormOption.option_id).all():
                options.append({
                    "label": o.label, "value": o.value,
                    "triggers_branch": o.triggers_branch,
                })
            fields.append({
                "field_id": f.field_id, "field_name": f.field_name,
                "field_type": f.field_type,
                "validation_rules": json.loads(f.validation_rules) if f.validation_rules else None,
                "show_if": json.loads(f.show_if) if f.show_if else None,
                "options": options,
            })
        steps.append({
            "step_id": step.step_id, "title": step.title, "prompt": step.prompt,
            "branch_dep": step.branch_dep, "fields": fields,
        })
    return {"steps": steps}


# ── Matching ─────────────────────────────────────────────────────────
class MatchPayload(BaseModel):
    ssc_gpa: float = Field(ge=1.0, le=5.0)
    hsc_gpa: float = Field(ge=1.0, le=5.0)
    attempt_status: str = Field(pattern="^(first|second_timer)$")
    track: str = Field(pattern="^(Engineering|Medical|General)$")
    institution_type: str = Field(pattern="^(Public|Private|International)$")
    preferred_locations: list[str] = Field(default_factory=list)
    target_unit: str | None = None
    family_income_bracket: str | None = None


def _result_id():
    import secrets
    return secrets.token_urlsafe(12)


@router.post("/match")
def match_endpoint(payload: MatchPayload,
                   user: User | None = Depends(optional_user),
                   db=Depends(get_db)):
    data = payload.model_dump()
    result = run_match(data, db)
    rid = _result_id()
    db.add(MatchSession(result_id=rid,
                        user_id=user.user_id if user else None,
                        payload_json=json.dumps(data),
                        result_json=json.dumps(result),
                        created_at=datetime.now(timezone.utc)))
    db.commit()
    result["result_id"] = rid
    return result


@router.get("/results")
def list_my_results(user: User | None = Depends(optional_user), db=Depends(get_db)):
    if not user:
        raise HTTPException(401, "Log in to view your saved results")
    rows = db.query(MatchSession).filter(MatchSession.user_id == user.user_id)\
        .order_by(MatchSession.created_at.desc()).limit(25).all()
    out = []
    for r in rows:
        payload = json.loads(r.payload_json)
        res = json.loads(r.result_json)
        out.append({
            "result_id": r.result_id,
            "created_at": r.created_at.isoformat() if r.created_at else None,
            "payload": payload,
            "total_gpa": res.get("student_summary", {}).get("calculated_total_gpa"),
            "match_count": len([u for u in res.get("matched_universities", []) if u.get("eligibility") == "eligible"]),
        })
    return out


@router.post("/results/{result_id}/claim")
def claim_result(result_id: str, user: User | None = Depends(optional_user),
                 db=Depends(get_db)):
    if not user:
        raise HTTPException(401, "Log in to save this result")
    session = db.query(MatchSession).get(result_id)
    if not session:
        raise HTTPException(404, "Result not found")
    if session.user_id is None:
        session.user_id = user.user_id
        db.commit()
    return {"status": "ok", "result_id": result_id}


@router.get("/results/{result_id}")
def get_result(result_id: str, db=Depends(get_db)):
    session = db.query(MatchSession).get(result_id)
    if not session:
        raise HTTPException(404, "Result not found")
    result = json.loads(session.result_json)
    result["result_id"] = result_id
    return result


# ── Universities (for reporter dropdown / directory) ─────────────────
@router.get("/universities")
def list_universities(db=Depends(get_db)):
    rows = db.query(University).filter(University.is_published == 1)\
        .order_by(University.name).all()
    return [{
        "id": u.id, "key": u.key, "name": u.name,
        "type": u.type, "track": u.track, "city": u.city,
    } for u in rows]


# ── Mentorship stories ───────────────────────────────────────────────
def _story_tags(s: MentorStory) -> list[str]:
    tags = []
    if s.is_second_timer:
        tags.append("second_timer")
    text = f"{s.department} {s.story_summary}".lower()
    if any(k in text for k in ("cse", "eee", "civil", "mech", "engineering", "buet", "ruet", "kuet", "cuet")):
        tags.append("engineering")
    if any(k in text for k in ("mbbs", "medical", "dmc", "cmc")):
        tags.append("medical")
    if any(k in text for k in ("bba", "business", "finance", "economics")):
        tags.append("business")
    if any(k in text for k in ("waiver", "scholarship", "merit", "cgpa")):
        tags.append("scholarship")
    return tags


@router.get("/stories")
def stories(track: str | None = None, second_timer: bool | None = None,
            db=Depends(get_db)):
    q = db.query(MentorStory).filter(MentorStory.is_published == 1)
    if second_timer is not None:
        q = q.filter(MentorStory.is_second_timer == int(second_timer))
    rows = q.all()
    out = [{
        "id": s.id, "name": s.name, "university": s.university,
        "department": s.department, "ssc_gpa": s.ssc_gpa, "hsc_gpa": s.hsc_gpa,
        "total_gpa": round(s.ssc_gpa + s.hsc_gpa, 2),
        "is_second_timer": bool(s.is_second_timer),
        "story_summary": s.story_summary,
        "tags": _story_tags(s),
    } for s in rows]
    if track:
        t = track.lower()
        out = [s for s in out if t in s["tags"] or t in s["department"].lower()]
    return out
