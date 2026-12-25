"""Idempotent seed loader: app/seed/seed_data.json -> SQLite.

Run:
  python -m app.seed.seed          # idempotent seed (keeps existing rows)
  python -m app.seed.seed --reset  # wipe database and re-seed fresh sample data + users
"""
import argparse
import json
import os
from datetime import date, datetime, timezone

from app.db import SessionLocal, engine
from app.api.auth_routes import hash_password
from app.models import (
    Base, CutMarkHistory, FormField, FormOption, FormStep, MentorStory, User,
    Scholarship, UniSubjectRequirement, University, UniversityEdit,
)

SEED_PATH = os.path.join(os.path.dirname(__file__), "seed_data.json")

DEFAULT_FORM_STEPS = [
    {
        "title": "Your results",
        "prompt": "Let's start with what you scored. These numbers decide almost everything — we check them against every university's official minimums.",
        "fields": [
            {"name": "ssc_gpa", "field_type": "number_input",
             "validation_rules": {"min": 1.0, "max": 5.0},
             "label": "SSC GPA", "help": "Your Grade-10 (SSC) GPA"},
            {"name": "hsc_gpa", "field_type": "number_input",
             "validation_rules": {"min": 1.0, "max": 5.0},
             "label": "HSC GPA", "help": "Your Grade-12 (HSC) GPA"},
        ],
    },
    {
        "title": "Your attempt",
        "prompt": "Have you attempted university admission before? Be honest — several public universities apply a small penalty for second-timers, and hiding it would only hurt you.",
        "fields": [
            {"name": "attempt_status", "field_type": "card_select",
             "options": [
                 {"label": "This is my first attempt", "value": "first"},
                 {"label": "I'm a second-timer (retaking)", "value": "second_timer"},
             ]},
        ],
    },
    {
        "title": "Your path",
        "prompt": "Which direction are you heading?",
        "fields": [
            {"name": "track", "field_type": "card_select",
             "options": [
                 {"label": "Engineering & Technology", "value": "Engineering"},
                 {"label": "Medical", "value": "Medical"},
                 {"label": "General / Others", "value": "General"},
             ]},
            {"name": "institution_type", "field_type": "card_select",
             "options": [
                 {"label": "Public — near-free, competitive", "value": "Public",
                  "triggers_branch": "public"},
                 {"label": "Private — flexible, costly (but waivers exist!)", "value": "Private",
                  "triggers_branch": "private"},
             ]},
        ],
    },
    {
        "title": "Where & what unit",
        "prompt": "Almost there — cities you'd actually study in, and for public Engineering students, your target unit.",
        "branch_dep": "public",
        "fields": [
            {"name": "preferred_locations", "field_type": "multi_select",
             "options": [
                 {"label": "Dhaka", "value": "Dhaka"},
                 {"label": "Rajshahi", "value": "Rajshahi"},
                 {"label": "Khulna", "value": "Khulna"},
                 {"label": "Chattogram", "value": "Chattogram"},
                 {"label": "Sylhet", "value": "Sylhet"},
                 {"label": "Anywhere", "value": "Anywhere"},
             ]},
            {"name": "target_unit", "field_type": "dropdown",
             "options": [
                 {"label": "No preference", "value": ""},
                 {"label": "Unit A", "value": "A"},
                 {"label": "Unit B", "value": "B"},
                 {"label": "Unit C", "value": "C"},
                 {"label": "Unit D", "value": "D"},
             ]},
        ],
    },
    {
        "title": "Family budget (optional)",
        "prompt": "This helps us find need-based aid you might qualify for. Pick the closest bracket — we never ask for exact income.",
        "branch_dep": "private",
        "fields": [
            {"name": "family_income_bracket", "field_type": "dropdown",
             "validation_rules": {"required": False},
             "options": [
                 {"label": "Prefer not to say", "value": ""},
                 {"label": "Below ৳3 lakh/year", "value": "0-300000"},
                 {"label": "৳3–6 lakh/year", "value": "300000-600000"},
                 {"label": "৳6–12 lakh/year", "value": "600000-1200000"},
                 {"label": "Above ৳12 lakh/year", "value": "1200000+"},
             ]},
        ],
    },
]


DEMO_USERS = [
    ("admin", "admin@demo.bd", "admin", 1),
    ("moderator_nusrat", "nusrat@demo.bd", "moderator", 1),
    ("reporter_tanvir", "tanvir@demo.bd", "reporter", 1),
    ("reporter_rakib", "rakib@demo.bd", "reporter", 1),
    ("student_rifat", "rifat@demo.bd", "customer", 1),
    ("spammer_khalek", "khalek@demo.bd", "customer", 0),
]

def seed_users(session):
    for username, email, role, active in DEMO_USERS:
        if not session.query(User).filter_by(username=username).first():
            session.add(User(username=username, email=email,
                             password_hash=hash_password("demo123"), role=role, is_active=active))
    session.commit()


def seed_edits(session):
    if session.query(UniversityEdit).count() > 0:
        return
    rep = session.query(User).filter_by(username="reporter_tanvir").first()
    adm = session.query(User).filter_by(username="admin").first()
    if not rep or not adm:
        return
    samples = [
        ("buet", {"min_total_gpa": 10.0}, {"min_total_gpa": 10.5}, "https://buet.ac.bd/admission", "2026 circular update", "pending", None),
        ("nsu", {"est_tuition_bdt": 480000}, {"est_tuition_bdt": 520000}, "https://nsu.ac.bd/fees", "tuition revision", "pending", None),
        ("brac", {"allows_second_timer": 1}, {"allows_second_timer": 0}, "https://brac.edu/admission-rules", "second timers no longer allowed", "pending", None),
        ("ruet", {"second_timer_penalty": 4}, {"second_timer_penalty": 3}, "https://ruet.ac.bd/admission", None, "approved", adm.user_id),
        ("dmc", {"min_total_gpa": 9.0}, {"min_total_gpa": 5.0}, "https://dmc.edu/admission", "rejected: source not official", "rejected", adm.user_id),
    ]
    now = datetime.now(timezone.utc)
    for key, before, changes, src, note, status, approved_by in samples:
        uni = session.query(University).filter_by(key=key).first()
        if not uni:
            continue
        session.add(UniversityEdit(
            uni_id=uni.id,
            editor_user_id=rep.user_id,
            diff_json=json.dumps({"before": before, "changes": changes}),
            source_url=src,
            note=note,
            status=status,
            approved_by=approved_by,
            created_at=now,
        ))
    session.commit()


def load(reset: bool = False):
    with open(SEED_PATH, encoding="utf-8") as f:
        data = json.load(f)

    engine_url = str(engine.url)
    if engine_url.startswith("sqlite"):
        db_path = engine_url.split("sqlite:///")[-1]
        os.makedirs(os.path.dirname(db_path), exist_ok=True)

    if reset:
        Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)

    with SessionLocal() as db:
        # ── Form steps/fields/options ────────────────────────────────
        if db.query(FormStep).count() == 0:
            for order, spec in enumerate(DEFAULT_FORM_STEPS):
                step = FormStep(title=spec["title"], prompt=spec["prompt"],
                                branch_dep=spec.get("branch_dep"))
                db.add(step)
                db.flush()
                for f_spec in spec["fields"]:
                    field = FormField(
                        step_id=step.step_id,
                        field_name=f_spec["name"],
                        field_type=f_spec["field_type"],
                        validation_rules=json.dumps(f_spec.get("validation_rules")),
                        show_if=json.dumps(f_spec.get("show_if")) if f_spec.get("show_if") else None,
                    )
                    db.add(field)
                    db.flush()
                    for o_spec in f_spec.get("options", []):
                        db.add(FormOption(
                            field_id=field.field_id,
                            label=o_spec["label"],
                            value=o_spec["value"],
                            triggers_branch=o_spec.get("triggers_branch"),
                        ))
            db.commit()

        # ── Universities ─────────────────────────────────────────────
        for u in data["universities"]:
            existing = db.query(University).filter(
                University.key == u["key"],
            ).one_or_none()
            if existing:
                uni = existing
            else:
                uni = University(
                    key=u["key"],
                    name=u["name"], type=u["type"], track=u["track"], city=u["city"],
                    unit=u.get("unit"),
                    min_ssc_gpa=u["min_ssc_gpa"], min_hsc_gpa=u["min_hsc_gpa"],
                    min_total_gpa=u["min_total_gpa"],
                    allows_second_timer=u.get("allows_second_timer", 1),
                    second_timer_penalty=u.get("second_timer_penalty", 0),
                    est_tuition_bdt=u.get("est_tuition_bdt"),
                    gpa_weight_info=u.get("gpa_weight_info"),
                    source_url=u.get("source_url"),
                    last_verified_at=date.fromisoformat(u["last_verified_at"]) if u.get("last_verified_at") else None,
                    is_published=1,
                )
                db.add(uni)
                db.flush()

            for s in u.get("subjects", []):
                if not db.query(UniSubjectRequirement).filter_by(
                        uni_id=uni.id, level=s["level"], subject=s["subject"]).count():
                    db.add(UniSubjectRequirement(
                        uni_id=uni.id, level=s["level"], subject=s["subject"],
                        min_gpa=s.get("min_gpa", 3.5)))

            for c in u.get("cut_marks", []):
                if not db.query(CutMarkHistory).filter_by(
                        uni_id=uni.id, unit=c["unit"], year=c["year"]).count():
                    db.add(CutMarkHistory(
                        uni_id=uni.id, unit=c["unit"], year=c["year"],
                        cut_mark=c["cut_mark"], seats=c.get("seats")))

            for s in u.get("scholarships", []):
                if not db.query(Scholarship).filter_by(
                        uni_id=uni.id, name=s["name"]).count():
                    db.add(Scholarship(
                        uni_id=uni.id, name=s["name"], waiver_type=s["waiver_type"],
                        criteria_json=json.dumps(s.get("criteria", {})),
                        pct_tuition_waiver=s["pct_tuition_waiver"],
                        covers_admission_fee=s.get("covers_admission_fee", 0),
                        covers_other_fees=s.get("covers_other_fees", 0),
                        retention_json=json.dumps(s.get("retention")) if s.get("retention") else None,
                        duration_semesters=s.get("duration_semesters"),
                        stackable=s.get("stackable", 0),
                        source_url=s["source_url"],
                        last_verified_at=date.fromisoformat(s["last_verified_at"]) if s.get("last_verified_at") else None,
                        is_published=1,
                    ))
            db.commit()

        # ── Stories ──────────────────────────────────────────────────
        for st in data.get("stories", []):
            if not db.query(MentorStory).filter_by(name=st["name"]).count():
                db.add(MentorStory(**st))
        db.commit()

        seed_users(db)
        seed_edits(db)

    print("Seed complete." + (" (database wiped & re-seeded)" if reset else ""))
    return data


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed the Admission Finder SQLite database.")
    parser.add_argument("--reset", "--wipe", action="store_true",
                        help="Wipe all tables and re-seed fresh sample data and users.")
    args = parser.parse_args()
    load(reset=args.reset)
