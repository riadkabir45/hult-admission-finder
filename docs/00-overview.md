# Higher Education & Admission Finder ("the Project")

## One-liner
A matching engine that tells under-guided Bangladeshi students — for free — which universities they are eligible for, **which scholarships they qualify for without knowing it**, and what their education will *actually* cost out-of-pocket.

## The thesis
Students with money and guidance can buy their way through admission chaos (coaching, consultants, senior networks). Students without either:
- pay for failed admission attempts,
- enter private universities at full tuition when they qualified for 50–100% merit waivers they never heard of,
- or give up entirely after one failed public-university attempt.

**We fix the information gap, not the capability gap.** The students don't lack ability — they lack a source that knows their situation and tells them the truth about eligibility, cost, and second chances.

## Target user (be precise in the deck)
- HSC-completed or graduating student in Bangladesh
- No paid counselor, no reliable senior network, limited family budget
- Possibly a **second timer** (failed a public admission attempt) — the most overlooked segment; every competitor's UI quietly punishes them
- Frequently unaware that private-uni waivers exist, what GPA unlocks them, or that they expire if semester CGPA drops

## What we show vs. what we claim
This is a **Hult Prize showcase build**. Four minutes on stage, four minutes of Q&A. Everything shown live must be real; everything not shown must be honest roadmap. See `01-scope.md` for the build/claim split.

## Document map
| Doc | Read when | Purpose |
|---|---|---|
| `01-scope.md` | before any coding | MVP cut: build vs. fake vs. roadmap |
| `02-architecture.md` | before scaffolding | stack, structure, data flow |
| `03-database-schema.md` | before schema | full revised SQL + rationale |
| `04-api-spec.md` | before endpoints | endpoint contracts |
| `05-matching-engine.md` | before logic | eligibility, tiering, second-timer rules |
| `06-scholarship-engine.md` | before cost calc | waiver modeling + cost-after-waiver |
| `07-data-governance.md` | before seeding data | where data comes from, trust & sourcing |
| `08-hult-deck-storyboard.md` | before the pitch | the 4-minute narrative, business model, SDG alignment |

## SDG alignment (scorecard: Impact)
- **SDG 4 – Quality Education (4.3, 4.4):** equal access to affordable technical/higher education; relevant information for enrollment.
- **SDG 10 – Reduced Inequalities (10.2, 10.3):** removes financial-information barriers that advantage guided, urban, wealthy applicants.
- Secondary: **SDG 8.6** — reduces the share of youth not in employment, education, or training caused by uninformed admission failures.
