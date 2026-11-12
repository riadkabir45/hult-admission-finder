# Data Governance: Sourcing, Moderation, Trust

Our promise to a student with no other guidance is that our numbers are true. Wrong tuition/waiver data ⇒ a student commits to a university their family cannot afford. Governance is therefore product-critical, not ops hygiene.

## Sourcing ladder (each row stores its tier)
| Tier | Source | Trust |
|---|---|---|
| 1 | Official admission circular / university's own site (PDF or page, URL stored) | Full |
| 2 | UGC (University Grants Commission) publications | Full |
| 3 | Reporter on-site verification (photo of notice board attached) | High |
| 4 | Community report | Blocked pending verification |

Rows carry `source_url` + `last_verified_at`; UI renders both. Frontend must refuse to render a numeric claim with no source — this constraint lives in the API layer (published rows without `source_url` are unpublishable).

## Workflow
```
Reporter submits/edits  →  diff saved to university_edits
                        →  admin reviews (diff view + source link)
                        →  approve ⇒ is_published=1, source recorded
```
- Admission-rule changes require `source_url`; blind edits are rejected at the API.
- Approval is one click on a pre-diffed change — lightweight enough that an admin actually does it.
- Every approved edit is attributed; rollback = republish prior diff.

## Accuracy freshness
- Circular data expires every admission cycle. Any row `last_verified_at` older than the current cycle shows the "verify" chip.
- For the MVP: the founding team IS the reporting staff; curate from Tier-1 sources and record as you go.

## Conflict handling
Two authorities disagree (common with waiver terms): store the conservative interpretation, note the conflict, and if it materially changes cost, flag the row for admin attention. When in doubt, overstate cost to the student — we never sell them a cheaper fantasy.

## Privacy
- Matching is anonymous; no account required. `match_sessions` stores inputs/results only, no names, no contact unless a student opts in to mentor contact.
- Mentor `contact_channel` is published only after the mentor confirms consent (moderation gate).
