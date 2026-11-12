"""Eligibility + tiering + scholarship-cost engines (docs/05, 06).

Pure functions over plain dicts/SQLAlchemy rows - unit-testable without HTTP.
"""
import json

ENGINEERING_TRACKS = {"Engineering"}
MEDICAL_TRACKS = {"Medical"}

GPA_THRESHOLD_STEM = 9.00
GPA_THRESHOLD_OTHER = 8.50

TIER_SAFETY_GAP = 10.0
TIER_REACH_GAP = -5.0

INCOME_BRACKETS = {
    "0-300000": (0, 300000),
    "300000-600000": (300000, 600000),
    "600000-1200000": (600000, 1200000),
    "1200000+": (1200000, None),
}

TYPICAL_ADMISSION_FEE_BDT = 25000
TYPICAL_SEMESTER_FIXED_FEE_BDT = 15000

# Student's estimated entrance-score proxy: total GPA x 20
# (SSC 15% weight on 5.0 + HSC 25% weight on 5.0 -> scaled 0-200)
EST_SCORE_PER_GPA_POINT = 20


def _total_gpa(payload):
    return round(payload["ssc_gpa"] + payload["hsc_gpa"], 2)


def _mentorship_trigger(payload):
    is_stem = payload["track"] in (ENGINEERING_TRACKS | MEDICAL_TRACKS)
    threshold = GPA_THRESHOLD_STEM if is_stem else GPA_THRESHOLD_OTHER
    total = _total_gpa(payload)
    show = total < threshold or payload.get("attempt_status") == "second_timer"
    return show, (
        "Your GPA is just a starting line, not your limit. Meet seniors who had "
        "similar GPAs and still cracked top public universities."
    ) if show else ""


def _subject_gaps(reqs, payload):
    gaps = []
    for r in reqs:
        level_gpa = payload["ssc_gpa"] if r.level == "ssc" else payload["hsc_gpa"]
        if level_gpa < r.min_gpa:
            gaps.append({
                "level": r.level, "subject": r.subject, "required": r.min_gpa,
                "yours": level_gpa,
                "reason": (f"{r.level.upper()} {r.subject} below required "
                           f"{r.min_gpa:.2f} (you have {level_gpa:.2f})"),
            })
    return gaps


def evaluate_eligibility(uni, subject_reqs, payload):
    """Returns (eligible, reasons, subject_gaps)."""
    reasons = []
    total = _total_gpa(payload)
    if payload["ssc_gpa"] < uni.min_ssc_gpa:
        reasons.append(f"SSC GPA {payload['ssc_gpa']:.2f} below required {uni.min_ssc_gpa:.2f}")
    if payload["hsc_gpa"] < uni.min_hsc_gpa:
        reasons.append(f"HSC GPA {payload['hsc_gpa']:.2f} below required {uni.min_hsc_gpa:.2f}")
    if total < uni.min_total_gpa:
        reasons.append(f"Total GPA {total:.2f} below required {uni.min_total_gpa:.2f}")
    gaps = _subject_gaps(subject_reqs, payload)
    reasons += [g["reason"] for g in gaps]
    return (not reasons), reasons, gaps


def evaluate_scholarship(sch, payload):
    """Evaluate criteria_json against student.

    Returns (status, missing_fields); status: qualifies|near_miss|no|needs_info
    near_miss threshold: fails by <= 0.25 GPA.
    """
    criteria = json.loads(sch.criteria_json or "{}")
    total = _total_gpa(payload)
    income = payload.get("family_income_bracket") or ""

    if criteria.get("hsc_full_total") and payload["hsc_gpa"] < 5.0:
        return "no", []

    checks = []
    if "min_total_gpa" in criteria:
        checks.append((total, criteria["min_total_gpa"]))
    if "min_ssc_gpa" in criteria:
        checks.append((payload["ssc_gpa"], criteria["min_ssc_gpa"]))
    if "min_hsc_gpa" in criteria:
        checks.append((payload["hsc_gpa"], criteria["min_hsc_gpa"]))
    for have, need in checks:
        if have < need:
            return ("near_miss", []) if (need - have) <= 0.25 else ("no", [])

    missing = []
    if "min_semester_cgpa_admitted" in criteria:
        missing.append("admitted semester CGPA (available after enrollment)")

    if "max_family_income_bdt" in criteria:
        if not income:
            return "needs_info", ["family income bracket"]
        lo, hi = INCOME_BRACKETS.get(income, (0, None))
        if lo > criteria["max_family_income_bdt"]:
            return "no", []

    if missing:
        return "needs_info", missing
    return "qualifies", []


def est_cost_after_waiver(uni, best_sch):
    """Year-1 out-of-pocket estimate -> (amount, applied_scholarship|None, warnings)."""
    sticker = uni.est_tuition_bdt or 0
    if best_sch is None:
        return sticker, None, ["No waiver applied - sticker price."]

    warnings = []
    tuition_after = sticker * (1 - best_sch.pct_tuition_waiver / 100)
    admission = 0 if best_sch.covers_admission_fee else TYPICAL_ADMISSION_FEE_BDT
    other = 0 if best_sch.covers_other_fees else 2 * TYPICAL_SEMESTER_FIXED_FEE_BDT
    if not best_sch.covers_admission_fee:
        warnings.append("Waiver excludes the one-time admission fee (est. Tk 25,000).")
    if not best_sch.covers_other_fees:
        warnings.append("Lab/library/activity fees are not covered by the waiver.")
    ret = json.loads(best_sch.retention_json or "null")
    if ret and ret.get("min_semester_cgpa"):
        warnings.append(
            f"Waiver is revoked if semester CGPA falls below {ret['min_semester_cgpa']:.2f}.")
    if best_sch.duration_semesters:
        warnings.append(f"Waiver applies for the first {best_sch.duration_semesters} semesters only.")
    return round(tuition_after + admission + other), best_sch, warnings


def pick_best_scholarship(scholarships, payload):
    """Highest published, qualifying waiver percentage."""
    best, best_pct = None, -1
    for s in scholarships:
        if not s.is_published:
            continue
        status, _ = evaluate_scholarship(s, payload)
        if status == "qualifies" and s.pct_tuition_waiver > best_pct:
            best, best_pct = s, s.pct_tuition_waiver
    return best


def _latest_cut(uni_id, unit, cuts_by_uni):
    rows = cuts_by_uni.get(uni_id, [])
    if unit:
        rows = [r for r in rows if r.unit == unit]
    if not rows:
        return None, []
    return rows[-1], rows


def _tier_for_public(latest_cut, history, penalty):
    """Effective cut-mark with upward-drift margin and second-timer penalty."""
    cut = latest_cut.cut_mark
    drift = 0.0
    if len(history) >= 2:
        recent = history[-3:]
        avg = sum(h.cut_mark for h in recent) / len(recent)
        drift = max(avg - cut, 0.0)
    return cut + drift + (penalty or 0)


def match(payload, db):
    """Full matching pipeline. Returns the MatchResponse dict (docs/04)."""
    from app.models import CutMarkHistory, Scholarship, UniSubjectRequirement, University

    total = _total_gpa(payload)
    inst = payload["institution_type"]
    second_timer = payload.get("attempt_status") == "second_timer"
    results, matched_scholarships = [], []
    excluded_second_timer_count = 0

    all_reqs = {}
    for r in db.query(UniSubjectRequirement).all():
        all_reqs.setdefault(r.uni_id, []).append(r)
    all_cuts = {}
    for c in db.query(CutMarkHistory).order_by(CutMarkHistory.year).all():
        all_cuts.setdefault(c.uni_id, []).append(c)

    query = db.query(University).filter(
        University.is_published == 1,
        University.type == inst,
        University.track == payload["track"],
    )
    locs = payload.get("preferred_locations") or []
    if locs and "Anywhere" not in locs:
        query = query.filter(University.city.in_(locs))
    if inst == "Public" and payload.get("target_unit"):
        query = query.filter((University.unit == payload["target_unit"]) |
                             (University.unit.is_(None)))

    for uni in query.all():
        if second_timer and inst == "Public" and not uni.allows_second_timer:
            excluded_second_timer_count += 1
            continue

        eligible, reasons, gaps = evaluate_eligibility(
            uni, all_reqs.get(uni.id, []), payload)

        notice = None
        if second_timer and inst == "Public" and uni.allows_second_timer:
            penalty = uni.second_timer_penalty or 0
            latest, _ = _latest_cut(uni.id, uni.unit, all_cuts)
            base_cut = latest.cut_mark if latest else None
            if penalty:
                if base_cut is not None:
                    notice = (f"Second-timer notice: {penalty} marks deducted. "
                              f"Aim for ~{base_cut + penalty:.1f} instead of {base_cut:.1f}.")
                else:
                    notice = f"Second-timer notice: {penalty} marks deducted."

        schs = db.query(Scholarship).filter(
            Scholarship.uni_id == uni.id, Scholarship.is_published == 1).all()
        applied = pick_best_scholarship(schs, payload)
        cost, applied, warnings = est_cost_after_waiver(uni, applied)

        tier = "Estimate"
        if eligible and inst == "Public":
            latest, hist = _latest_cut(uni.id, uni.unit, all_cuts)
            if latest:
                est_score = total * EST_SCORE_PER_GPA_POINT
                penalty = uni.second_timer_penalty if second_timer else 0
                gap = est_score - _tier_for_public(latest, hist, penalty)
                if gap >= TIER_SAFETY_GAP:
                    tier = "Safety"
                elif gap >= TIER_REACH_GAP:
                    tier = "Match"
                else:
                    tier = "Reach"
        elif eligible:
            tier = "Match"

        if applied:
            matched_scholarships.append({
                "university": uni.name, "name": applied.name,
                "pct_tuition_waiver": applied.pct_tuition_waiver,
                "source_url": applied.source_url,
            })

        results.append({
            "id": uni.id, "name": uni.name, "type": uni.type, "city": uni.city,
            "tier": tier,
            "eligibility": "eligible" if eligible else "ineligible",
            "eligibility_reasons": reasons,
            "second_timer_notice": notice,
            "subject_gaps": gaps,
            "best_scholarship": ({"name": applied.name,
                                  "pct_tuition_waiver": applied.pct_tuition_waiver}
                                 if applied else None),
            "est_cost_after_waiver_bdt": cost if eligible else None,
            "sticker_tuition_bdt": uni.est_tuition_bdt,
            "warnings": warnings if eligible else [],
            "source_url": uni.source_url,
            "last_verified_at": (uni.last_verified_at.isoformat()
                                 if uni.last_verified_at else None),
        })

    tier_order = {"Match": 0, "Safety": 1, "Reach": 2, "Estimate": 3}
    results.sort(key=lambda r: (
        tier_order[r["tier"]],
        r["est_cost_after_waiver_bdt"] or r["sticker_tuition_bdt"] or 10**12,
    ))

    show_banner, banner = _mentorship_trigger(payload)
    costs = [r["est_cost_after_waiver_bdt"] for r in results
             if r["est_cost_after_waiver_bdt"] is not None]
    summary = {
        "calculated_total_gpa": total,
        "show_mentorship_banner": show_banner,
        "banner_message": banner,
        "excluded_second_timer_count": excluded_second_timer_count or None,
    }
    if costs:
        summary["affordability_context"] = (
            f"Your estimated out-of-pocket ranges "
            f"Tk {min(costs):,}-Tk {max(costs):,}/year across matches.")

    return {
        "student_summary": summary,
        "matched_universities": results,
        "matched_scholarships": matched_scholarships,
    }
