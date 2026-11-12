"""Engine unit tests — the demo's insurance (docs/05 testing rule).

Run: .venv/bin/python -m pytest tests/ -q
"""
import json

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db import Base
from app.models import (
    CutMarkHistory, Scholarship, UniSubjectRequirement, University,
)
from app.engines.matching import (
    evaluate_eligibility, evaluate_scholarship, est_cost_after_waiver,
    pick_best_scholarship, _mentorship_trigger,
)


@pytest.fixture
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False},
                           poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)
    s = Session()
    yield s
    s.close()


def make_uni(db, **kw):
    import itertools
    _seq = getattr(make_uni, "_seq", 0) + 1
    make_uni._seq = _seq
    uni = University(key=kw.pop("key", f"test-uni-{_seq}"),
                     name=kw.pop("name", "Test U"), type=kw.pop("type", "Private"),
                     track=kw.pop("track", "General"), city=kw.pop("city", "Dhaka"),
                     min_ssc_gpa=kw.pop("min_ssc_gpa", 3.0),
                     min_hsc_gpa=kw.pop("min_hsc_gpa", 3.0),
                     min_total_gpa=kw.pop("min_total_gpa", 6.0),
                     est_tuition_bdt=kw.pop("est_tuition_bdt", 400000),
                     is_published=1, **kw)
    db.add(uni)
    db.flush()
    return uni


STUDENT = {"ssc_gpa": 5.0, "hsc_gpa": 5.0, "attempt_status": "first",
           "track": "General", "institution_type": "Private",
           "preferred_locations": ["Dhaka"]}


# ── Eligibility ──────────────────────────────────────────────────────
def test_full_marks_pass_all_gates(db):
    uni = make_uni(db, min_ssc_gpa=5.0, min_hsc_gpa=5.0, min_total_gpa=10.0)
    ok, reasons, gaps = evaluate_eligibility(uni, [], STUDENT)
    assert ok and not reasons and not gaps


def test_total_gpa_gate_catches_partial(db):
    uni = make_uni(db, min_ssc_gpa=4.0, min_hsc_gpa=4.5, min_total_gpa=9.6)
    ok, reasons, _ = evaluate_eligibility(uni, [], STUDENT | {"hsc_gpa": 4.4})
    assert not ok
    assert any("HSC GPA" in r for r in reasons)
    assert any("Total GPA" in r for r in reasons)


def test_subject_gap_blocks_medical(db):
    uni = make_uni(db, type="Public", track="Medical")
    req = UniSubjectRequirement(uni_id=uni.id, level="hsc", subject="Biology",
                                min_gpa=4.5)
    db.add(req)
    db.flush()
    student = STUDENT | {"track": "Medical", "hsc_gpa": 4.4}  # science, no Biology credit
    ok, reasons, gaps = evaluate_eligibility(uni, [req], student)
    assert not ok
    assert "HSC Biology" in reasons[0]


# ── Scholarship evaluation ───────────────────────────────────────────
def make_sch(db, uni, criteria, pct, retention=None, published=1, stackable=0):
    s = Scholarship(uni_id=uni.id, name="S", waiver_type="merit",
                    criteria_json=json.dumps(criteria), pct_tuition_waiver=pct,
                    covers_admission_fee=0, covers_other_fees=0,
                    retention_json=json.dumps(retention) if retention else None,
                    source_url="https://example.com/circular.pdf",
                    is_published=published, stackable=stackable)
    db.add(s)
    db.flush()
    return s


def test_qualifies_for_full_merit(db):
    uni = make_uni(db)
    sch = make_sch(db, uni, {"min_total_gpa": 10.0}, 100)
    assert evaluate_scholarship(sch, STUDENT)[0] == "qualifies"


def test_near_miss_flagged(db):
    uni = make_uni(db)
    sch = make_sch(db, uni, {"min_total_gpa": 10.0}, 50)
    status, _ = evaluate_scholarship(sch, STUDENT | {"hsc_gpa": 4.9})
    assert status == "near_miss"  # 9.9 vs 10.0 -> within 0.25


def test_hard_miss_not_near(db):
    uni = make_uni(db)
    sch = make_sch(db, uni, {"min_total_gpa": 10.0}, 50)
    status, _ = evaluate_scholarship(sch, STUDENT | {"hsc_gpa": 4.0})
    assert status == "no"


def test_need_based_requires_income(db):
    uni = make_uni(db)
    sch = make_sch(db, uni, {"max_family_income_bdt": 300000}, 30)
    assert evaluate_scholarship(sch, STUDENT)[0] == "needs_info"
    ok, _ = evaluate_scholarship(sch, STUDENT | {"family_income_bracket": "0-300000"})
    assert ok == "qualifies"
    assert evaluate_scholarship(sch, STUDENT | {"family_income_bracket": "1200000+"})[0] == "no"


def test_hsc_full_total_condition(db):
    uni = make_uni(db)
    sch = make_sch(db, uni, {"min_total_gpa": 9.5, "hsc_full_total": True}, 100)
    assert evaluate_scholarship(sch, STUDENT)[0] == "qualifies"
    assert evaluate_scholarship(sch, STUDENT | {"hsc_gpa": 4.6})[0] == "no"


def test_pick_best_is_highest_qualifying(db):
    uni = make_uni(db)
    make_sch(db, uni, {"min_total_gpa": 8.0}, 25)
    best = make_sch(db, uni, {"min_total_gpa": 10.0}, 100)
    got = pick_best_scholarship(db.query(Scholarship).all(), STUDENT)
    assert got.id == best.id


# ── Cost engine ──────────────────────────────────────────────────────
def test_cost_reveals_fine_print(db):
    uni = make_uni(db, est_tuition_bdt=400000)
    sch = make_sch(db, uni, {"min_total_gpa": 9.0}, 50,
                   retention={"min_semester_cgpa": 3.75})
    cost, applied, warnings = est_cost_after_waiver(uni, sch)
    # 50% of 400k = 200k + 25k admission + 30k fees
    assert cost == 255000
    assert any("CGPA" in w for w in warnings)       # retention clause shown
    assert any("admission fee" in w for w in warnings)


def test_full_waiver_still_has_fees(db):
    uni = make_uni(db, est_tuition_bdt=420000)
    sch = make_sch(db, uni, {}, 100)
    cost, _, _ = est_cost_after_waiver(uni, sch)
    assert cost == 55000  # not zero — fees remain, honestly displayed


# ── Mentorship trigger ───────────────────────────────────────────────
def test_banner_for_borderline_stem():
    show, msg = _mentorship_trigger(STUDENT | {"track": "Engineering",
                                               "hsc_gpa": 3.9})
    assert show and "starting line" in msg


def test_no_banner_for_top_stem():
    show, _ = _mentorship_trigger(STUDENT | {"track": "Engineering"})
    assert not show


def test_banner_always_for_second_timer():
    show, _ = _mentorship_trigger(STUDENT | {"track": "Engineering",
                                             "attempt_status": "second_timer"})
    assert show
