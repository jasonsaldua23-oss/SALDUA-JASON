-- Mentorship between alumni: experienced graduates guide recent ones.

CREATE TABLE mentor_settings (
    user_id      INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    accepting    INTEGER NOT NULL DEFAULT 1 CHECK (accepting IN (0, 1)),
    max_mentees  INTEGER NOT NULL DEFAULT 2 CHECK (max_mentees BETWEEN 1 AND 10),
    availability TEXT NOT NULL DEFAULT '',          -- e.g. "Saturday mornings, online"
    about        TEXT NOT NULL DEFAULT '',          -- what they can help with
    updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE mentor_topics (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    topic   TEXT NOT NULL,
    PRIMARY KEY (user_id, topic)
);

CREATE TABLE mentorships (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    mentee_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    mentor_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    topic            TEXT NOT NULL,
    message          TEXT NOT NULL,                 -- the mentee's request
    status           TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled', 'ended')),
    response_message TEXT NOT NULL DEFAULT '',
    created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    responded_at     TEXT,
    ended_at         TEXT,
    CHECK (mentee_id != mentor_id)
);
-- one open request or active mentorship per pair
CREATE UNIQUE INDEX idx_mentorships_open_pair ON mentorships(mentee_id, mentor_id) WHERE status IN ('pending', 'accepted');
CREATE INDEX idx_mentorships_mentor ON mentorships(mentor_id, status);
CREATE INDEX idx_mentorships_mentee ON mentorships(mentee_id, status);

CREATE TABLE mentorship_sessions (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    mentorship_id    INTEGER NOT NULL REFERENCES mentorships(id) ON DELETE CASCADE,
    proposed_by      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    scheduled_at     TEXT NOT NULL,                 -- ISO-8601 UTC, entered and shown in Philippine time
    duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (duration_minutes BETWEEN 15 AND 240),
    mode             TEXT NOT NULL CHECK (mode IN ('online', 'in_person')),
    location         TEXT NOT NULL DEFAULT '',      -- meeting link or place
    agenda           TEXT NOT NULL DEFAULT '',
    status           TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'confirmed', 'cancelled', 'done')),
    created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_sessions_mentorship ON mentorship_sessions(mentorship_id, scheduled_at);
