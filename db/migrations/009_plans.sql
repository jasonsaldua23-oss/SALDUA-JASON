-- Learning resources and development plans (skill gap → plan).

-- Only reviewed resources (provider and cost checked by career services) are suggested to alumni.
CREATE TABLE resources (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    kind          TEXT NOT NULL CHECK (kind IN ('skill', 'credential', 'experience')),
    skill_id      INTEGER REFERENCES skills(id) ON DELETE CASCADE,
    credential_id INTEGER REFERENCES credentials(id) ON DELETE CASCADE,
    title         TEXT NOT NULL,
    provider      TEXT NOT NULL DEFAULT '',
    format        TEXT NOT NULL DEFAULT '',
    cost          TEXT NOT NULL DEFAULT '',
    url           TEXT NOT NULL DEFAULT '',
    hours         INTEGER CHECK (hours IS NULL OR hours BETWEEN 1 AND 1000),
    reviewed      INTEGER NOT NULL DEFAULT 0 CHECK (reviewed IN (0, 1)),
    created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    CHECK ((kind = 'skill' AND skill_id IS NOT NULL AND credential_id IS NULL)
        OR (kind = 'credential' AND credential_id IS NOT NULL AND skill_id IS NULL)
        OR (kind = 'experience' AND skill_id IS NULL AND credential_id IS NULL))
);
CREATE INDEX idx_resources_skill ON resources(skill_id);
CREATE INDEX idx_resources_credential ON resources(credential_id);
CREATE UNIQUE INDEX idx_resources_title ON resources(kind, COALESCE(skill_id, 0), COALESCE(credential_id, 0), title);

-- A plan toward one job. Target dates are worked out from started_on and weekly_hours, so they stay put once set.
CREATE TABLE plans (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    job_id       INTEGER REFERENCES jobs(id) ON DELETE SET NULL,
    title        TEXT NOT NULL,                  -- the job's title and organization when the plan was made
    weekly_hours INTEGER NOT NULL DEFAULT 6 CHECK (weekly_hours BETWEEN 1 AND 40),
    started_on   TEXT NOT NULL,                  -- YYYY-MM-DD
    created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE UNIQUE INDEX idx_plans_user_job ON plans(user_id, job_id) WHERE job_id IS NOT NULL;

-- One gap to close. Study items run one after another at the weekly hours; experience builds in parallel.
CREATE TABLE plan_items (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    plan_id       INTEGER NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
    position      INTEGER NOT NULL,
    kind          TEXT NOT NULL CHECK (kind IN ('skill', 'credential', 'experience')),
    skill_id      INTEGER REFERENCES skills(id) ON DELETE SET NULL,
    credential_id INTEGER REFERENCES credentials(id) ON DELETE SET NULL,
    career_area   TEXT,                          -- experience items
    label         TEXT NOT NULL,
    tag           TEXT NOT NULL DEFAULT '',      -- Essential, Required, Preferred ...
    have          REAL NOT NULL DEFAULT 0,       -- level or years when the plan was made
    need          REAL NOT NULL DEFAULT 0,
    resource_id   INTEGER REFERENCES resources(id) ON DELETE SET NULL,
    hours         INTEGER,                       -- study hours planned; NULL for experience
    weeks         INTEGER NOT NULL DEFAULT 1,
    status        TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'doing', 'done', 'skipped')),
    done_at       TEXT,
    UNIQUE (plan_id, position)
);
CREATE INDEX idx_plan_items_plan ON plan_items(plan_id);
