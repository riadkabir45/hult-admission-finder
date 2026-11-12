# Database Schema (revised)

Changes from the original blueprint: cut-mark **history**, **subject requirements**, a real **scholarships** model, **match sessions**, and **sourced rows**. Rationale follows each addition.

```sql
PRAGMA foreign_keys = ON;

-- ── 1. Identity & RBAC ────────────────────────────────────────────────
CREATE TABLE users (
    user_id        INTEGER PRIMARY KEY AUTOINCREMENT,
    username       TEXT UNIQUE NOT NULL,
    email          TEXT UNIQUE NOT NULL,
    password_hash  TEXT NOT NULL,               -- argon2id, never MD5/SHA
    role           TEXT CHECK(role IN ('customer','reporter','admin')) DEFAULT 'customer',
    is_active      INTEGER DEFAULT 1,
    created_at     DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ── 2. Dynamic form engine (unchanged shape, now with conditional depth)
CREATE TABLE form_steps (
    step_id      INTEGER PRIMARY KEY AUTOINCREMENT,
    title        TEXT NOT NULL,
    prompt       TEXT NOT NULL,
    branch_dep   TEXT NULL                      -- 'public','private','international'
);
CREATE TABLE form_fields (
    field_id          INTEGER PRIMARY KEY AUTOINCREMENT,
    step_id           INTEGER NOT NULL REFERENCES form_steps(step_id) ON DELETE CASCADE,
    field_name        TEXT NOT NULL,
    field_type        TEXT NOT NULL,           -- card_select|number_input|multi_select|dropdown
    validation_rules  TEXT NULL,               -- JSON, e.g. {"min":1.00,"max":5.00}
    show_if           TEXT NULL                -- NEW: JSON condition {"field":"track","eq":"Engineering"}
                                               -- enables deeper flows than a single branch hop
);
CREATE TABLE form_options (
    option_id       INTEGER PRIMARY KEY AUTOINCREMENT,
    field_id        INTEGER NOT NULL REFERENCES form_fields(field_id) ON DELETE CASCADE,
    label           TEXT NOT NULL,
    value           TEXT NOT NULL,
    triggers_branch TEXT NULL
);

-- ── 3. Universities ───────────────────────────────────────────────────
CREATE TABLE universities (
    id                    INTEGER PRIMARY KEY AUTOINCREMENT,
    name                  TEXT NOT NULL,
    type                  TEXT NOT NULL,        -- Public|Private|International
    track                 TEXT NOT NULL,        -- Engineering|Medical|General
    city                  TEXT NOT NULL,
    unit                  TEXT NULL,            -- 'A'|'B'|'C'|'D', NULL for un-unit unis
    min_ssc_gpa           REAL NOT NULL,
    min_hsc_gpa           REAL NOT NULL,
    min_total_gpa         REAL NOT NULL,
    allows_second_timer   INTEGER DEFAULT 1,
    second_timer_penalty  INTEGER DEFAULT 0,    -- marks (3-5 typical)
    est_tuition_bdt       INTEGER NULL,         -- per year, sticker price
    gpa_weight_info       TEXT NULL,
    source_url            TEXT NULL,            -- NEW: official circular link
    last_verified_at      DATE NULL,            -- NEW: data hygiene
    is_published          INTEGER DEFAULT 0,    -- NEW: moderation gate
    created_by_user_id    INTEGER REFERENCES users(user_id)
);

-- NEW 3a. Subject requirements — GPA alone disqualifies students wrongly
-- (e.g. Engineering requires HSC Physics+Math). This is a top killer of
-- naive GPA-only matchers.
CREATE TABLE uni_subject_requirements (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    uni_id         INTEGER NOT NULL REFERENCES universities(id) ON DELETE CASCADE,
    level          TEXT NOT NULL,               -- 'ssc'|'hsc'
    subject        TEXT NOT NULL,               -- 'Physics','Math','Biology','English',...
    min_gpa        REAL NOT NULL DEFAULT 3.50
);

-- NEW 3b. Cut-mark HISTORY — a single prev_cut_mark misleads; cuts move yearly.
-- Enables trend display and a safer "estimate band" for students.
CREATE TABLE cut_mark_history (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    uni_id      INTEGER NOT NULL REFERENCES universities(id) ON DELETE CASCADE,
    unit        TEXT NOT NULL,
    year        INTEGER NOT NULL,               -- admission year
    cut_mark    REAL NOT NULL,
    seats       INTEGER NULL,
    UNIQUE (uni_id, unit, year)
);
-- Latest 2-3 years power: trend arrow (▲▼), safety margin calc, and
-- honest "this estimate assumes cuts hold steady" wording.

-- ── 4. Scholarships — the headline feature, modeled properly ─────────
CREATE TABLE scholarships (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    uni_id              INTEGER NOT NULL REFERENCES universities(id) ON DELETE CASCADE,
    name                TEXT NOT NULL,          -- e.g. "Full Merit Waiver"
    waiver_type         TEXT NOT NULL,          -- 'merit'|'need'|'sibling'|'alumni'|'sports'|'other'
    criteria_json       TEXT NOT NULL,
    /* e.g. {"min_total_gpa": 9.50, "min_ssc_gpa": 5.00, "hsc_full_total": true,
             "max_family_income_bdt": null, "requires_admission_test": true} */
    pct_tuition_waiver  INTEGER NOT NULL,       -- 0-100
    covers_admission_fee  INTEGER DEFAULT 0,    -- NEW: waivees are burned by fee-only exclusions
    covers_other_fees   INTEGER DEFAULT 0,
    retention_json      TEXT NULL,
    /* NEW: the fine print that kills scholarships silently.
       e.g. {"min_semester_cgpa": 3.75, "credit_load_min": 15} */
    duration_semesters  INTEGER NULL,           -- NULL = whole program
    stackable           INTEGER DEFAULT 0,      -- can combine with other waivers?
    source_url          TEXT NOT NULL,          -- mandatory: official circular
    last_verified_at    DATE NULL,
    is_published        INTEGER DEFAULT 0
);

-- ── 5. Mentors & stories ─────────────────────────────────────────────
CREATE TABLE mentors_stories (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    name               TEXT NOT NULL,
    university         TEXT NOT NULL,
    department         TEXT NOT NULL,
    ssc_gpa            REAL NOT NULL,
    hsc_gpa            REAL NOT NULL,
    is_second_timer    INTEGER DEFAULT 0,
    story_summary      TEXT NOT NULL,
    contact_channel    TEXT NULL,               -- NEW: 'email'|'linkedin'|'whatsapp' + value
    is_published       INTEGER DEFAULT 0,       -- NEW: moderation gate (stories are user-generated)
    created_by_user_id INTEGER REFERENCES users(user_id)
);

-- ── 6. NEW Match sessions — revisit/share/comparison + demo analytics ─
CREATE TABLE match_sessions (
    result_id       TEXT PRIMARY KEY,           -- nanoid-style opaque token
    payload_json    TEXT NOT NULL,              -- the student's inputs
    result_json     TEXT NOT NULL,              -- computed output snapshot
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ── 7. NEW Reporter audit trail — admission data misleads thousands;
--        mistakes must be revertible and attributable.
CREATE TABLE university_edits (
    edit_id        INTEGER PRIMARY KEY AUTOINCREMENT,
    uni_id         INTEGER NOT NULL REFERENCES universities(id),
    editor_user_id INTEGER NOT NULL REFERENCES users(user_id),
    diff_json      TEXT NOT NULL,               -- before/after
    source_url     TEXT NULL,                   -- required for admission-rule changes
    approved_by    INTEGER NULL REFERENCES users(user_id), -- admin gate before publish
    created_at     DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_uni_track_type_city ON universities(track, type, city);
CREATE INDEX idx_sch_uni ON scholarships(uni_id, is_published);
```

## Seeding strategy
- `app/seed/*.json` — curated dataset, reviewed against circulars by the team.
- Loader is idempotent (keyed on uni name+unit). Seed data ships with the repo; the demo never depends on live entry.

## Migration path
SQLite → Postgres later: avoid SQLite-only tricks beyond standard SQL; keep IDs as integers; use parameterized queries only.
