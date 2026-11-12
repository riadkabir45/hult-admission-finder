# Scholarship & Cost Engine

The pitch's emotional peak: *"You qualify for 3 waivers you didn't know existed — here is what you'll actually pay."*

## Why this module is the product, not a feature
Our user's failure mode: a student with HSC GPA 5.00 enrolls at a private university paying full tuition because nobody explained that (a) she qualifies for a 50–100% merit waiver, (b) it can evaporate after semester 1 if CGPA dips below 3.75, (c) it excludes the admission fee and lab fees anyway. We surface all three, up front.

## Cost calculation
```
sticker_year        = uni.est_tuition_bdt
waiver_pct          = highest applicable non-stackable waiver;
                      if a stackable pair exists, apply secondary only to remaining portion
tuition_after       = sticker_year × (1 − waiver_pct/100)
admission_fee_once  = uni admission fee if NOT covered by covers_admission_fee
semester_fixed      = lab/library/activity fees if NOT covered by covers_other_fees
year1_cost          = tuition_after + admission_fee_once(once) + semester_fixed×2
```
Display contract — always show three numbers, never hide the gap between them:
1. **Sticker** yearly tuition,
2. **After waiver**, yearly,
3. **Fine print chips:** "excludes admission fee", "requires CGPA ≥ 3.75 every semester", "first 8 semesters only".

`retention_json` renders as an explicit warning card, not buried text: *"⚠ This waiver is revoked if semester CGPA falls below 3.75."*

## Waiver evaluation order
1. Filter to published scholarships at matched unis.
2. Evaluate `criteria_json` — all conditions AND-ed; unknown/missing student data ⇒ scholarship is "needs info", listed gray with the missing field named.
3. Rank by net year-1 benefit (waiver_pct × sticker + covered fees), tie-break by fewer conditions.

## Income-based (need) waivers
`max_family_income_bdt` in criteria; form collects an optional income bracket (never exact income — dignity). Brackets: `< 3L`, `3–6L`, `6–12L`, `12L+` BDT/year.

## Honesty rules (non-negotiable — this is our trust moat)
- Percentages come from `scholarships.source_url` = the official circular or the uni's own scholarship page. No blog numbers.
- `last_verified_at` shown on-screen. Stale > 12 months ⇒ chip "Verify with registrar".
- If a uni publishes conflicting rules in two places, we record the conservative one and note the conflict in the row's `gpa_weight_info`-style remark field.

## Seed priority for demo
Pick unis that maximize on-stage contrast: at least 2 generous-waiver privates, 1 with a harsh retention clause (for the fine-print moment), and 1–2 public unis (the "near-free" comparison beat).
