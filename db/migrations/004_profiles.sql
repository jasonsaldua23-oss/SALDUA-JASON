-- Profiles: intro, about, photos, work experience, education, skills, certifications, projects and career preferences.

-- uploaded images; the file itself is stored in data/uploads/<id>.<ext>, outside the public folder
CREATE TABLE files (
    id         TEXT PRIMARY KEY,                -- random, unguessable
    owner_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind       TEXT NOT NULL CHECK (kind IN ('photo', 'banner', 'post_image')),
    mime       TEXT NOT NULL CHECK (mime IN ('image/jpeg', 'image/png', 'image/webp')),
    size       INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

ALTER TABLE profiles ADD COLUMN about TEXT NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN location TEXT NOT NULL DEFAULT '';      -- free text, e.g. "Malolos, Bulacan"
ALTER TABLE profiles ADD COLUMN photo_file_id TEXT REFERENCES files(id) ON DELETE SET NULL;
ALTER TABLE profiles ADD COLUMN banner_file_id TEXT REFERENCES files(id) ON DELETE SET NULL;
-- "I have no work experience yet" / "I have no certificates yet": lets matching tell "none" (not met) from "not filled in" (unknown)
ALTER TABLE profiles ADD COLUMN no_experience INTEGER NOT NULL DEFAULT 0 CHECK (no_experience IN (0, 1));
ALTER TABLE profiles ADD COLUMN no_certifications INTEGER NOT NULL DEFAULT 0 CHECK (no_certifications IN (0, 1));

-- names typed by members create a credential entry tagged with who typed it; staff review them later
ALTER TABLE credentials ADD COLUMN created_by INTEGER REFERENCES users(id) ON DELETE SET NULL;

CREATE TABLE experience (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title           TEXT NOT NULL,
    company         TEXT NOT NULL,
    career_area     TEXT NOT NULL,              -- a career area or "Other field"; only matching areas count toward a job's experience
    employment_type TEXT NOT NULL CHECK (employment_type IN ('Full-time', 'Part-time', 'Contract', 'Self-employed', 'Internship / OJT')),
    location        TEXT NOT NULL DEFAULT '',
    start_month     TEXT NOT NULL,              -- YYYY-MM
    end_month       TEXT,                       -- YYYY-MM, or NULL while it is the current job
    description     TEXT NOT NULL DEFAULT '',
    created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_experience_user ON experience(user_id);

-- other schools and courses; the BIT degree itself comes from the verified details in profiles
CREATE TABLE education (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    school      TEXT NOT NULL,
    degree      TEXT NOT NULL,
    field       TEXT NOT NULL DEFAULT '',
    start_year  INTEGER,
    end_year    INTEGER,
    description TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_education_user ON education(user_id);

CREATE TABLE user_skills (
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    skill_id   INTEGER NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
    level      INTEGER NOT NULL CHECK (level IN (1, 2, 3)),   -- 1 Basic, 2 Working, 3 Advanced
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (user_id, skill_id)
);

CREATE TABLE certifications (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    credential_id  INTEGER NOT NULL REFERENCES credentials(id),
    issuer         TEXT NOT NULL DEFAULT '',
    issued_month   TEXT,                        -- YYYY-MM
    expires_month  TEXT,                        -- YYYY-MM, or NULL if it does not expire
    credential_ref TEXT NOT NULL DEFAULT '',    -- certificate or licence number
    url            TEXT NOT NULL DEFAULT '',
    created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (user_id, credential_id)
);

CREATE TABLE projects (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title       TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    url         TEXT NOT NULL DEFAULT '',
    start_month TEXT,
    end_month   TEXT,
    created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_projects_user ON projects(user_id);

-- career preferences, used by job matching (career area 70%, location 30% of the preferences part)
CREATE TABLE career_interests (
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    career_area TEXT NOT NULL,
    PRIMARY KEY (user_id, career_area)
);

CREATE TABLE preferred_regions (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    region  TEXT NOT NULL,
    PRIMARY KEY (user_id, region)
);
