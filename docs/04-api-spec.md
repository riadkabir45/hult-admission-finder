# API Specification

Conventions: JSON bodies, bearer JWT where auth applies, all errors `{"detail": "..."}` with proper status codes. Anonymous match flow is intentional (friction kills the demo).

## Public
| Method | Path                                | Body                                                                                               | Returns                                                                                                   |
| ------ | ----------------------------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| GET    | `/api/form/config?branch=`          | —                                                                                                  | Ordered steps → fields (with `validation_rules`, `show_if`) → options. One call renders the whole wizard. |
| POST   | `/api/match`                        | `{ssc_gpa, hsc_gpa, attempt_status, track, institution_type, preferred_locations[], target_unit?}` | MatchResponse (below). Saves to `match_sessions`, returns `result_id`.                                    |
| GET    | `/api/results/{result_id}`          | —                                                                                                  | Stored result (shareable page).                                                                           |
| GET    | `/api/stories?track=&second_timer=` | —                                                                                                  | Published mentor stories, filterable.                                                                     |
| POST   | `/api/stories`                      | —                                                                                                  | Submit story → `is_published=0` (queued for moderation).                                                  |

### MatchResponse shape (contract — frontend depends on it)
```json
{
  "result_id": "kX9fQ…",
  "student_summary": {
    "calculated_total_gpa": 9.0,
    "show_mentorship_banner": true,
    "banner_message": "Your GPA is just a starting line…",
    "affordability_context": "Your estimated out-of-pocket ranges ৳80k–340k/year across matches"
  },
  "matched_universities": [
    {
      "id": 3, "name": "...", "type": "Private", "city": "Dhaka",
      "tier": "Safety",                       // NEW: Safety | Match | Reach
      "eligibility": "eligible",              // eligible | ineligible (badge)
      "eligibility_reasons": ["HSC GPA 4.42 below required 4.50"],  // NEW: actionable, not just red
      "second_timer_notice": null,            // or "aims for 148 instead of 145"
      "cut_mark_trend": {"years":[2024,2025,2026],"cuts":[142,145,147],"arrow":"up"},
      "best_scholarship": { "name": "Merit 50%", "pct_tuition_waiver": 50 },
      "est_cost_after_waiver_bdt": 185000,    // NEW: THE number
      "sticker_tuition_bdt": 370000,
      "subject_gaps": [],                     // NEW: e.g. ["HSC Biology missing for Medical"]
      "source_url": "https://…/circular.pdf",
      "last_verified_at": "2026-01-10"
    }
  ],
  "matched_scholarships": [ ... ]             // NEW: "you qualify for these"
}
```
**Design decision:** eligibility responses always carry `eligibility_reasons` and `subject_gaps`. A red badge with no reason is useless to our exact audience; "you're short by 0.08 HSC GPA" or "you need Physics in HSC" is itself information value.

## Auth
| Method | Path | Roles | Notes |
|---|---|---|---|
| POST | `/api/auth/register` | — | argon2id hash; default role customer |
| POST | `/api/auth/login` | — | access JWT (15 min) + refresh (7 d); revocation via `is_active` DB check middleware |
| GET | `/api/me` | any | profile + role |

## Reporter
| Method | Path | Roles |
|---|---|---|
| POST | `/api/reporter/universities` | reporter, admin |
| PATCH | `/api/reporter/universities/{id}` | reporter, admin |
| POST | `/api/reporter/universities/{id}/cut-marks` | reporter, admin |
| POST | `/api/reporter/scholarships` | reporter, admin |

Writes land with `is_published=0` and require a `source_url`; admin approval flips to published (see `07`).

## Admin
| Method | Path | Roles |
|---|---|---|
| GET | `/api/admin/users` | admin |
| PATCH | `/api/admin/users/{id}/role` | admin |
| GET | `/api/admin/pending-edits` | admin |
| POST | `/api/admin/edits/{edit_id}/approve` | admin |

## RBAC middleware (implementation note)
`verify_role([roles])` decorator: decode JWT → check `is_active` (DB hit per request; cheap on SQLite) → check role → inject `request.user`. 401 vs 403 distinguished (invalid vs insufficient).
