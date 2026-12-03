-- Jobs and internships, their requirements, saved jobs and applications.

CREATE TABLE jobs (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    poster_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    org_name    TEXT NOT NULL,
    title       TEXT NOT NULL,
    description TEXT NOT NULL,
    career_area TEXT NOT NULL,
    region      TEXT NOT NULL,                  -- one of the regions, used by matching
    location    TEXT NOT NULL DEFAULT '',       -- free text, e.g. "Malolos, Bulacan"
    work_mode   TEXT NOT NULL CHECK (work_mode IN ('onsite', 'hybrid', 'remote')),
    job_type    TEXT NOT NULL CHECK (job_type IN ('full_time', 'part_time', 'contract', 'internship')),
    min_years   REAL NOT NULL DEFAULT 0 CHECK (min_years >= 0),
    salary      TEXT NOT NULL DEFAULT '',
    closes_on   TEXT,                           -- YYYY-MM-DD; open until then (inclusive)
    status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
    hidden_at   TEXT,                           -- hidden by career services
    hidden_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_jobs_open ON jobs(status, created_at);
CREATE INDEX idx_jobs_poster ON jobs(poster_id);

-- essential skills count double in the match score; a lower level earns partial credit
CREATE TABLE job_skills (
    job_id    INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    skill_id  INTEGER NOT NULL REFERENCES skills(id),
    level     INTEGER NOT NULL CHECK (level IN (1, 2, 3)),
    essential INTEGER NOT NULL DEFAULT 1 CHECK (essential IN (0, 1)),
    PRIMARY KEY (job_id, skill_id)
);

-- a missing required (mandatory) credential is reported separately and ranks the job lower
CREATE TABLE job_credentials (
    job_id        INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    credential_id INTEGER NOT NULL REFERENCES credentials(id),
    mandatory     INTEGER NOT NULL DEFAULT 0 CHECK (mandatory IN (0, 1)),
    PRIMARY KEY (job_id, credential_id)
);

CREATE TABLE saved_jobs (
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    job_id     INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (user_id, job_id)
);

-- the snapshot is exactly what the applicant agreed to share, so later profile edits do not change it
CREATE TABLE applications (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    job_id         INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    applicant_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    note           TEXT NOT NULL DEFAULT '',
    snapshot       TEXT NOT NULL,              -- JSON
    match_score    INTEGER NOT NULL,
    status         TEXT NOT NULL DEFAULT 'received'
                   CHECK (status IN ('received', 'shortlisted', 'interview', 'not_selected', 'hired')),
    status_message TEXT NOT NULL DEFAULT '',
    withdrawn_at   TEXT,
    created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (job_id, applicant_id)
);
CREATE INDEX idx_applications_applicant ON applications(applicant_id);
