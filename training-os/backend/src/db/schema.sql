-- Training OS schema
-- Single-athlete system; no user table needed. Athlete row is a singleton.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- ATHLETE (singleton)
-- ============================================================================
CREATE TABLE athlete (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name            TEXT NOT NULL,
  bodyweight_kg   NUMERIC(5,2) NOT NULL,
  body_fat_pct    NUMERIC(4,2),
  lean_mass_kg    NUMERIC(5,2),
  age             INTEGER,
  sex             CHAR(1) CHECK (sex IN ('M','F')),
  training_age_years INTEGER,
  rehab_history   JSONB DEFAULT '[]'::jsonb,
  long_term_goal  TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- PLATE INVENTORY (what Michi actually has in the gym)
-- Used for plate-snapping prescribed loads.
-- ============================================================================
CREATE TABLE plate_inventory (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  equipment   TEXT NOT NULL,   -- 'LH' (Langhantel), 'KH' (Kurzhantel), 'Machine', etc.
  plate_kg    NUMERIC(5,2) NOT NULL,
  pair_count  INTEGER NOT NULL DEFAULT 2,   -- usable in pairs
  notes       TEXT
);

-- ============================================================================
-- PLANS
-- A plan is a training block (e.g., "BC Oberkörper Phase 3")
-- ============================================================================
CREATE TABLE plans (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name            TEXT NOT NULL,
  phase           INTEGER CHECK (phase BETWEEN 1 AND 3),
  source          TEXT NOT NULL CHECK (source IN ('trigonum','mtm','ai_generated','manual')),
  source_file     TEXT,                     -- original filename if uploaded
  source_metadata JSONB DEFAULT '{}'::jsonb,-- parser output, coach notes, etc.
  is_active       BOOLEAN NOT NULL DEFAULT true,
  weeks           INTEGER,
  deload_week     INTEGER,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  archived_at     TIMESTAMPTZ
);

-- A plan contains ordered blocks (A, B, C...) which contain exercises
-- Blocks can be singles, supersets, or trisets (A1/A2/A3 pairing convention)
CREATE TABLE plan_blocks (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  plan_id      UUID NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  letter       CHAR(1) NOT NULL,     -- A, B, C, D
  pairing      TEXT NOT NULL CHECK (pairing IN ('single','superset','triset')),
  sort_order   INTEGER NOT NULL,
  UNIQUE (plan_id, letter)
);

CREATE TABLE plan_exercises (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  block_id          UUID NOT NULL REFERENCES plan_blocks(id) ON DELETE CASCADE,
  slot_label        TEXT NOT NULL,   -- 'A1', 'A2', 'B1', etc.
  name              TEXT NOT NULL,   -- German name: "KH 45° Schrägbankdrücken"
  cues              TEXT,
  prescribed_sets   INTEGER NOT NULL,
  prescribed_reps   TEXT NOT NULL,   -- "5", "6-8", "AMRAP"
  tempo             TEXT,            -- "4010" (Trigonum 4-digit convention)
  rest_seconds      INTEGER,
  equipment         TEXT,            -- 'KH', 'LH', 'SZ', 'KB', 'BW', 'Cable', 'Machine'
  target_rpe        NUMERIC(3,1),
  rationale         TEXT,
  sort_order        INTEGER NOT NULL,
  UNIQUE (block_id, slot_label)
);

-- ============================================================================
-- SESSIONS (actual training, logged by Michi)
-- ============================================================================
CREATE TABLE sessions (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  plan_id      UUID REFERENCES plans(id) ON DELETE SET NULL,
  session_date DATE NOT NULL,
  started_at   TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  session_rpe  NUMERIC(3,1),
  note         TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_sessions_date ON sessions(session_date DESC);

-- Per-set logging: each set gets its own row. This is the source of truth.
CREATE TABLE session_sets (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id          UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  plan_exercise_id    UUID REFERENCES plan_exercises(id) ON DELETE SET NULL,
  -- Denormalized in case plan_exercise is deleted/edited later:
  exercise_name       TEXT NOT NULL,
  set_number          INTEGER NOT NULL,
  target_reps         INTEGER,
  target_kg           NUMERIC(6,2),
  actual_reps         INTEGER,
  actual_kg           NUMERIC(6,2),
  rpe                 NUMERIC(3,1),
  is_top_set          BOOLEAN NOT NULL DEFAULT false,
  note                TEXT,
  logged_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (session_id, plan_exercise_id, set_number)
);

CREATE INDEX idx_sets_exercise ON session_sets(plan_exercise_id);
CREATE INDEX idx_sets_name     ON session_sets(exercise_name);

-- ============================================================================
-- CHECK-INS (every 3rd session; RP autoregulation framework)
-- ============================================================================
CREATE TABLE check_ins (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  collected_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  session_id            UUID REFERENCES sessions(id) ON DELETE SET NULL,
  recovery_quality      INTEGER CHECK (recovery_quality BETWEEN 1 AND 10),
  joint_pain            TEXT[] DEFAULT '{}',
  life_load_next_7_days TEXT CHECK (life_load_next_7_days IN ('low','medium','high')),
  motivation            INTEGER CHECK (motivation BETWEEN 1 AND 10),
  notes                 TEXT
);

-- ============================================================================
-- GOALS (performance-based, longevity-framed)
-- ============================================================================
CREATE TABLE goals (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  text          TEXT NOT NULL,
  exercise_name TEXT,
  target_value  TEXT,                -- "8 reps × 80 kg"
  target_date   DATE,
  type          TEXT CHECK (type IN ('strength','skill','endurance','mobility','body_comp')),
  status        TEXT NOT NULL CHECK (status IN ('proposed','active','achieved','abandoned')),
  rationale     TEXT,
  source        TEXT CHECK (source IN ('athlete','ai_coach','human_coach')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  achieved_at   TIMESTAMPTZ,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- SPORT LOAD (weekly hours, split into neuromuscular vs. aerobic buckets)
-- ============================================================================
CREATE TABLE sport_load_weeks (
  id                   UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  week_start           DATE NOT NULL UNIQUE,
  neuromuscular_hours  NUMERIC(4,1) NOT NULL DEFAULT 0,
  aerobic_hours        NUMERIC(4,1) NOT NULL DEFAULT 0,
  activities           JSONB DEFAULT '[]'::jsonb,  -- [{name, hours, bucket, date}]
  notes                TEXT
);

CREATE TABLE upcoming_events (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name       TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date   DATE,
  priority   TEXT CHECK (priority IN ('A','B','C')),
  event_type TEXT CHECK (event_type IN ('surf','mtb','road','tennis','cycling_event','travel_recovery','other')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- AI COACH INTERACTIONS
-- Track what the AI suggested and what was accepted/rejected.
-- Used for "after 3 rejections of the same pattern, surface to next context".
-- ============================================================================
CREATE TABLE coach_calls (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  called_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  mode            TEXT NOT NULL CHECK (mode IN ('progression','template','generate')),
  context_json    JSONB NOT NULL,   -- what we sent
  response_json   JSONB,            -- what Claude returned
  error           TEXT,
  tokens_input    INTEGER,
  tokens_output   INTEGER
);

CREATE TABLE coach_suggestions (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  coach_call_id     UUID NOT NULL REFERENCES coach_calls(id) ON DELETE CASCADE,
  plan_exercise_id  UUID REFERENCES plan_exercises(id) ON DELETE SET NULL,
  exercise_name     TEXT NOT NULL,
  suggestion_json   JSONB NOT NULL,   -- the nextSession block
  status            TEXT NOT NULL CHECK (status IN ('pending','accepted','rejected','modified')),
  decided_at        TIMESTAMPTZ,
  rejection_reason  TEXT
);

CREATE INDEX idx_suggestions_exercise ON coach_suggestions(exercise_name);
CREATE INDEX idx_suggestions_status   ON coach_suggestions(status);

-- ============================================================================
-- ESTIMATED 1RMs (computed locally; refreshed on every logged session)
-- ============================================================================
CREATE TABLE estimated_maxes (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  exercise_name   TEXT NOT NULL UNIQUE,
  e1rm_kg         NUMERIC(6,2) NOT NULL,
  method          TEXT NOT NULL DEFAULT 'Epley',
  based_on_set_id UUID REFERENCES session_sets(id) ON DELETE SET NULL,
  based_on_desc   TEXT,      -- human-readable: "8×70 kg on 2025-12-15"
  confidence      TEXT NOT NULL CHECK (confidence IN ('low','medium','high')),
  last_updated    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- UPLOADED FILES (coach plans, original source of truth retained)
-- ============================================================================
CREATE TABLE uploaded_files (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  filename       TEXT NOT NULL,
  mime_type      TEXT NOT NULL,
  size_bytes     INTEGER NOT NULL,
  content        BYTEA NOT NULL,     -- store the actual file
  parsed_plan_id UUID REFERENCES plans(id) ON DELETE SET NULL,
  uploaded_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
