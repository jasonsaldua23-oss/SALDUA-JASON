-- Graduate tracer survey, and announcements and events from career services.

-- one response per graduate, updated in place; answers is JSON keyed by question
CREATE TABLE tracer_responses (
    user_id           INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    answers           TEXT NOT NULL,
    employment_status TEXT NOT NULL,
    submitted_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- set from the tracer survey, so every report agrees
ALTER TABLE profiles ADD COLUMN employment_status TEXT;

CREATE TABLE announcements (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    author_id  INTEGER REFERENCES users(id) ON DELETE SET NULL,
    title      TEXT NOT NULL,
    body       TEXT NOT NULL,
    audience   TEXT NOT NULL DEFAULT 'all' CHECK (audience IN ('all', 'alumni', 'employer')),
    link_url   TEXT NOT NULL DEFAULT '',
    show_until TEXT,                         -- YYYY-MM-DD, shown through that day; NULL = until removed
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_announcements_until ON announcements(show_until);

CREATE TABLE events (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    author_id   INTEGER REFERENCES users(id) ON DELETE SET NULL,
    title       TEXT NOT NULL,
    description TEXT NOT NULL,
    starts_at   TEXT NOT NULL,               -- ISO-8601 UTC, entered and shown in Philippine time
    ends_at     TEXT,
    location    TEXT NOT NULL DEFAULT '',    -- a place, or "Online"
    link_url    TEXT NOT NULL DEFAULT '',    -- registration or meeting link
    audience    TEXT NOT NULL DEFAULT 'all' CHECK (audience IN ('all', 'alumni', 'employer')),
    created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    CHECK (ends_at IS NULL OR ends_at >= starts_at)
);
CREATE INDEX idx_events_start ON events(starts_at);
