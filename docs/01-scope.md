# Scope: Build / Fake / Roadmap

Rule for a Hult demo: **anything shown live must be genuinely functional; anything mentioned verbally must be honestly labeled as roadmap.** Judges probe fake things; never let them catch a dead claim.

## Tier 1 — BUILD (demo backbone)
| Feature                                                             | Why it earns scorecard points                                         |
| ------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Dynamic form flow (SSC/HSC GPA, attempt, track, cities, unit)       | Feels alive, personal; proves the "backend-driven forms" architecture |
| Match engine w/ green/red badges + Reach/Match/Safety tiers         | Core idea, executed                                                   |
| Second-timer logic (bans + penalty notices)                         | **Differentiator.** No competitor handles retakers honestly           |
| Scholarship reveal: "You qualify for N waivers" + cost-after-waiver | Emotional peak of the pitch; the actual business insight              |
| Mentorship banner + stories page (curated, static-ish)              | The "hope" narrative — cheap to build, big impact on stage            |
| Saved result page (shareable link)                                  | Makes the demo feel like a product, not a script                      |

Data for Tier 1: **hand-curated real dataset — 8–12 institutions**, sourced from official admission circulars (see `07-data-governance.md`). Quality > quantity for the demo. Numbers must withstand a judge asking "where did this come from?"

## Tier 2 — STUB (exists, minimal, not shown)
- Auth (single demo account; real JWT flow stubbed but functional)
- Reporter submission form (works, no moderation queue yet)
- Admin role management (works, ugly)

## Tier 3 — ROADMAP ONLY (slide content, never pretend)
- Multi-year cut-mark trends UI (schema supports it from day 1 — see `03`)
- Automated circular ingestion / scraping
- SMS/local-language (Bangla) interface for feature phones
- University-side applicant lead dashboard
- Guardian mode

## Non-goals for MVP (explicitly)
- Real-time scraping of all universities
- Payment processing
- Native mobile app
- Content moderation tooling at scale
- Multi-country

## Definition of demo-ready
1. Fresh visitor → answers form → sees tiered matches + waivers + cost table in **under 2 minutes**.
2. A second-timer profile visibly produces different, honest results (the penalty notice appears on stage).
3. Every number on screen traces to a source link stored in our own database.
4. Demo runs offline from a laptop (SQLite + local server) — no venue-WiFi gamble.
