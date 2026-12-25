"""Moderation router: reporter submits university edits, admin approves/rejects.

Governance rules enforced here (docs/07):
- A rule-change edit without source_url is rejected (blind edits unpublishable).
- Approve applies diff_json to the university row and records who/when.
- Reject keeps the row untouched (audit only).
"""
import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.auth import current_user, require_moderator, require_reporter
from app.db import get_db
from app.models import University, UniversityEdit, User

router = APIRouter(prefix="/api/edits", tags=["moderation"])

ALLOWED_FIELDS = {
    "min_ssc_gpa", "min_hsc_gpa", "min_total_gpa", "allows_second_timer",
    "second_timer_penalty", "est_tuition_bdt", "unit", "city", "track",
}


class EditPayload(BaseModel):
    uni_key: str
    changes: dict
    source_url: str | None = None
    note: str | None = None


def _edit_out(e: UniversityEdit) -> dict:
    return {
        "edit_id": e.edit_id,
        "uni_id": e.uni_id,
        "uni_key": e.university.key if e.university else None,
        "status": e.status,
        "diff_json": json.loads(e.diff_json),
        "source_url": e.source_url,
        "note": e.note,
        "editor_user_id": e.editor_user_id,
        "approved_by": e.approved_by,
        "created_at": e.created_at.isoformat() if e.created_at else None,
    }


@router.post("", status_code=201)
def submit_edit(payload: EditPayload,
                _role: str = Depends(require_reporter),
                user: User = Depends(current_user),
                db: Session = Depends(get_db)):
    uni = db.query(University).filter(University.key == payload.uni_key).first()
    if not uni:
        raise HTTPException(404, f"Unknown university key: {payload.uni_key}")

    changes = {k: v for k, v in payload.changes.items() if k in ALLOWED_FIELDS}
    if not changes:
        raise HTTPException(422, "No editable fields in changes "
                                 f"(allowed: {sorted(ALLOWED_FIELDS)})")
    # Governance gate: numeric/rule claims need a source
    if not payload.source_url:
        raise HTTPException(422, "source_url is required — blind edits are rejected "
                                 "(docs/07: admission-rule changes require a source)")

    edit = UniversityEdit(
        uni_id=uni.id,
        editor_user_id=user.user_id,
        diff_json=json.dumps({"changes": changes, "before": {
            k: getattr(uni, k) for k in changes
        }}),
        source_url=payload.source_url,
        note=payload.note,
        status="pending",
        created_at=datetime.now(timezone.utc),
    )
    db.add(edit)
    db.commit()
    db.refresh(edit)
    return _edit_out(edit)


@router.get("")
def list_edits(status: str = "pending", role: str = Depends(require_reporter),
               db: Session = Depends(get_db)):
    if status not in ("pending", "approved", "rejected", "all"):
        raise HTTPException(422, "status must be pending|approved|rejected|all")
    q = db.query(UniversityEdit)
    if status != "all":
        q = q.filter(UniversityEdit.status == status)
    return [_edit_out(e) for e in q.order_by(UniversityEdit.edit_id.desc()).limit(100)]


@router.post("/{edit_id}/approve")
def approve_edit(edit_id: int,
                 _role: str = Depends(require_moderator),
                 user: User = Depends(current_user),
                 db: Session = Depends(get_db)):
    edit = db.get(UniversityEdit, edit_id)
    if not edit:
        raise HTTPException(404, "Edit not found")
    if edit.status != "pending":
        raise HTTPException(409, f"Edit already {edit.status}")

    diff = json.loads(edit.diff_json)
    uni = db.get(University, edit.uni_id)
    for k, v in diff["changes"].items():
        setattr(uni, k, v)
    if edit.source_url:
        uni.source_url = edit.source_url
    uni.last_verified_at = datetime.now(timezone.utc).date()
    edit.status = "approved"
    edit.approved_by = user.user_id
    edit.created_at = edit.created_at or datetime.now(timezone.utc)
    db.commit()
    return _edit_out(edit)


@router.post("/{edit_id}/reject")
def reject_edit(edit_id: int, role: str = Depends(require_moderator),
                db: Session = Depends(get_db)):
    edit = db.get(UniversityEdit, edit_id)
    if not edit:
        raise HTTPException(404, "Edit not found")
    if edit.status != "pending":
        raise HTTPException(409, f"Edit already {edit.status}")
    edit.status = "rejected"
    db.commit()
    return _edit_out(edit)
