# Architecture

## Style
**Backend-driven dynamic architecture.** The frontend is thin; form definitions, business rules, and data all live server-side. This matters twice: (a) admission rules change yearly and we must not redeploy UI, (b) for the pitch, "rules are data, not code" is a strong architecture line.

```
┌─────────────┐     ┌──────────────────────────────────────────┐
│  Thin SPA    │────▶│  FastAPI (or Express)                     │
│  (React/     │     │  ├── /api/form      (dynamic form config) │
│   Vue/vanilla│     │  ├── /api/match     (eligibility engine)  │
│   + Tailwind)│     │  ├── /api/scholarships (waiver calc)      │
└─────────────┘     │  ├── /api/auth      (stubbed JWT)         │
                    │  ├── /api/reporter  (data entry)          │
                    │  └── /api/admin                           │
                    │        │                                   │
                    │   SQLite (WAL mode)                       │
                    └──────────────────────────────────────────┘
```

## Stack (deliberately boring = demo-safe)
- **Backend:** Python + FastAPI. Single process, zero external services.
- **DB:** SQLite with `PRAGMA foreign_keys=ON`, WAL mode. Runs from a file — the demo laptop does not need WiFi. Path to Postgres later is trivial (no exotic SQL in the codebase).
- **Frontend:** React (Vite) + Tailwind. Server-rendered fallback not needed for MVP.
- **Deploy for demo:** one laptop, `uvicorn` + static build; cloud deploy only if time permits.

## Principles
1. **Rules are data.** GPA thresholds, waiver tiers, penalty rules live in DB rows, not Python constants — except arithmetic that's genuinely universal.
2. **Every displayed number is traceable.** If the UI renders a GPA minimum or a waiver %, the row behind it carries a `source_url` and `last_verified_at`. UI shows "Verified: Jan 2026 · [source]" — this doubles as a trust feature in the pitch.
3. **Deterministic matching.** Same input → same output, every time. Judges re-run demos.
4. **Match requests are anonymous but return a token** (`result_id`) so a student can revisit/share without signing up (removes signup friction from the demo flow).

## Project layout
```
app/
  api/            routers: form, match, scholarships, auth, reporter, admin
  engines/        matching.py, scholarship_cost.py, tiering.py
  models/         SQLAlchemy models mirroring 03-schema
  seed/           curated real dataset (JSON) + loader
web/              Vite React app
tests/            engine unit tests (rules do NOT ship without tests)
docs/             these documents
```

## Performance envelope
Matching is a handful of indexed SELECTs over ~hundreds of rows — sub-10ms. No caching needed. If scrape ingestion comes later, that becomes a worker process; keep API pure-read/write today.
