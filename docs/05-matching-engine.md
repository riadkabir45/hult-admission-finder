# Matching Engine (`POST /api/match`)

## Inputs
`scc_gpa, hsc_gpa, attempt_status ('first'|'second_timer'), track, institution_type, preferred_locations[], target_unit?`

Total GPA = ssc + hsc (max 10.0 — display alongside the student's own number so they see the arithmetic; transparency builds trust).

## Pipeline (ordered — order matters for output quality)
1. **Hard filters:** track, type, city ∈ preferred, unit (Public: `unit = target OR unit IS NULL`).
2. **Subject requirement check (NEW):** for each uni, any `uni_subject_requirements` row the student fails ⇒ not eligible, reason listed in `subject_gaps`. This prevents the classic false-positive: GPA 5.00 across the board but no Biology → Medical track rejection.
3. **GPA gates:** passes_ssc, passes_hsc, passes_total — all independent booleans. Eligible iff all pass AND no subject gaps.
4. **Second-timer rules (Public only):**
   - `allows_second_timer = 0` → excluded from results entirely (but log it: "2 universities don't accept second timers" teaches instead of hiding).
   - Else: `adjusted_target = latest_prev_cut + second_timer_penalty`; notice: *"Second-timer notice: N marks deducted — aim for ~{adjusted_target} in {uni}."*
5. **Tiering (NEW — replaces binary green/red as the primary sort):**
   For eligible public unis with cut history:
   ```
   gap = (student estimated entrance score) − latest cut mark
   Safety:  gap ≥ +10     Match:  −5 … +10     Reach:  gap < −5
   ```
   For unis without usable cut data or private unis: tier from GPA position vs. `min_total_gpa` + label tiers conservatively as "Estimate".
   Rendering order: Match, Safety, Reach; ineligible unis collapsed below with reasons.
6. **Sort within tier:** by `est_cost_after_waiver_bdt` ascending — for our audience, affordability outranks prestige.

## Scholarship eligibility (computed inline; see `06` for model)
For every published scholarship at matched unis, evaluate `criteria_json` against the student profile:
- Pass ⇒ enters `matched_scholarships` ("You qualify for these") **and** drives `est_cost_after_waiver_bdt` on the uni row (highest non-stackable applicable waiver; stacking honored only if `stackable=1`).
- Near-miss (fails by ≤ 0.25 GPA) ⇒ surfaced as *"Reach waiver: raise HSC to 4.75 → unlocks 50%"*. This turns near-misses into motivation instead of silence.

## Mentorship smart trigger (retained, tightened)
```
is_stem = track in {Engineering, Medical}
threshold = is_stem ? 9.00 : 8.50
show_banner = (total_gpa < threshold) OR attempt_status == 'second_timer'
banner: "Your GPA is just a starting line, not your limit. Meet seniors
         who had similar GPAs and still cracked top public universities."
```
Banner links to `/stories` pre-filtered to mentors whose (ssc+hsc) is within ±0.5 of the student's — **matching by similarity**, so the hope is evidence-shaped, not generic.

## Zero-result handling (NEW — never a dead end)
If nothing matches: return nearest misses sorted by how close they came, each with the exact gap and the cheapest remediation ("your HSC Math GPA is 0.2 short"). Plus the mentorship banner plus evergreen guidance. No student leaves the screen with only red.

## Testing rule
Every rule in this file gets a unit test with a named fixture student (e.g. `second-timer-chemistry-gap`). The engine is the product; its tests are the demo's insurance.
