-- Skillbridge PostgreSQL Schema (Supabase)
-- Complete schema equivalent to SQLite migrations 001 through 022.
-- Timestamps are stored as ISO-8601 UTC text matching lib/time.ts (nowIso()).
-- Requires the citext extension in extensions (enabled automatically by lib/db.ts).

CREATE TABLE IF NOT EXISTS settings (
    key        TEXT PRIMARY KEY,
    value      TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

INSERT INTO settings (key, value)
VALUES ('match_weights', '{"skills":50,"cred":20,"exp":20,"pref":10}')
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS skills (
    id         SERIAL PRIMARY KEY,
    name       CITEXT NOT NULL UNIQUE,
    category   TEXT NOT NULL,
    active     INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS link_previews (
    url         TEXT PRIMARY KEY,
    status      TEXT NOT NULL CHECK (status IN ('ok', 'failed')),
    title       TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    site_name   TEXT NOT NULL DEFAULT '',
    fetched_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS login_attempts (
    id         SERIAL PRIMARY KEY,
    email      CITEXT NOT NULL,
    ip         TEXT,
    success    INTEGER NOT NULL CHECK (success IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS email_outbox (
    id         SERIAL PRIMARY KEY,
    to_email   CITEXT NOT NULL,
    subject    TEXT NOT NULL,
    body_text  TEXT NOT NULL,
    sent_at    TEXT,
    error      TEXT,
    created_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS audit_log (
    id           SERIAL PRIMARY KEY,
    created_at   TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    actor_id     INTEGER,
    actor_name   TEXT,
    actor_email  TEXT,
    action       TEXT NOT NULL,
    target_type  TEXT,
    target_id    INTEGER,
    target_label TEXT,
    details      TEXT,
    ip           TEXT
);

CREATE TABLE IF NOT EXISTS users (
    id                SERIAL PRIMARY KEY,
    email             CITEXT NOT NULL UNIQUE,
    password_hash     TEXT NOT NULL,
    role              TEXT NOT NULL CHECK (role IN ('alumni', 'employer', 'admin', 'faculty', 'reviewer')),
    first_name        TEXT NOT NULL,
    last_name         TEXT NOT NULL,
    slug              TEXT NOT NULL UNIQUE,
    status            TEXT NOT NULL DEFAULT 'unverified_email'
                      CHECK (status IN ('unverified_email', 'onboarding', 'pending', 'active', 'rejected', 'suspended')),
    email_verified_at TEXT,
    submitted_at      TEXT,
    verified_at       TEXT,
    verified_by       INTEGER REFERENCES users(id) ON DELETE SET NULL,
    rejection_reason  TEXT,
    last_seen_at      TEXT,
    created_at        TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    updated_at        TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    welcome_pending   INTEGER NOT NULL DEFAULT 0 CHECK (welcome_pending IN (0, 1)),
    read_receipts     INTEGER NOT NULL DEFAULT 1 CHECK (read_receipts IN (0, 1))
);

CREATE TABLE IF NOT EXISTS files (
    id         TEXT PRIMARY KEY,
    owner_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind       TEXT NOT NULL CHECK (kind IN ('photo', 'banner', 'post_image')),
    mime       TEXT NOT NULL CHECK (mime IN ('image/jpeg', 'image/png', 'image/webp')),
    size       INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS credentials (
    id              SERIAL PRIMARY KEY,
    name            TEXT NOT NULL,
    normalized_name TEXT NOT NULL UNIQUE,
    active          INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    created_at      TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    created_by      INTEGER REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS profiles (
    user_id             INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    id_number           TEXT,
    program             TEXT,
    grad_year           INTEGER,
    headline            TEXT NOT NULL DEFAULT '',
    updated_at          TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    about               TEXT NOT NULL DEFAULT '',
    location            TEXT NOT NULL DEFAULT '',
    photo_file_id       TEXT REFERENCES files(id) ON DELETE SET NULL,
    banner_file_id      TEXT REFERENCES files(id) ON DELETE SET NULL,
    no_experience       INTEGER NOT NULL DEFAULT 0 CHECK (no_experience IN (0, 1)),
    no_certifications   INTEGER NOT NULL DEFAULT 0 CHECK (no_certifications IN (0, 1)),
    employment_status   TEXT,
    open_to_work        INTEGER NOT NULL DEFAULT 0 CHECK (open_to_work IN (0, 1)),
    school              TEXT,
    birth_date          TEXT,
    mobile              TEXT,
    job_title           TEXT,
    employer_name       TEXT,
    career_goal         TEXT,
    research_consent    INTEGER NOT NULL DEFAULT 0 CHECK (research_consent IN (0, 1)),
    research_consent_at TEXT
);

CREATE TABLE IF NOT EXISTS employer_profiles (
    user_id       INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    org_name      TEXT NOT NULL,
    industry      TEXT NOT NULL,
    website       TEXT NOT NULL DEFAULT '',
    region        TEXT NOT NULL,
    about         TEXT NOT NULL DEFAULT '',
    contact_title TEXT NOT NULL,
    updated_at    TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS sessions (
    id         TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    user_agent TEXT,
    ip         TEXT,
    created_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS email_tokens (
    id         SERIAL PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind       TEXT NOT NULL CHECK (kind IN ('verify_email', 'reset_password')),
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    used_at    TEXT,
    created_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS sign_in_challenges (
    id         TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code_hash  TEXT NOT NULL,
    next_path  TEXT NOT NULL,
    attempts   INTEGER NOT NULL DEFAULT 0,
    sent_at    TEXT NOT NULL,
    expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS trusted_devices (
    id         TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_agent TEXT,
    created_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS employer_invites (
    id               SERIAL PRIMARY KEY,
    email            CITEXT NOT NULL,
    org_name         TEXT NOT NULL,
    message          TEXT NOT NULL DEFAULT '',
    token_hash       TEXT NOT NULL UNIQUE,
    invited_by       INTEGER REFERENCES users(id) ON DELETE SET NULL,
    expires_at       TEXT NOT NULL,
    accepted_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    accepted_at      TEXT,
    revoked_at       TEXT,
    sent_at          TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    created_at       TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS career_interests (
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    career_area TEXT NOT NULL,
    PRIMARY KEY (user_id, career_area)
);

CREATE TABLE IF NOT EXISTS preferred_regions (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    region  TEXT NOT NULL,
    PRIMARY KEY (user_id, region)
);

CREATE TABLE IF NOT EXISTS user_skills (
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    skill_id   INTEGER NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
    level      INTEGER NOT NULL CHECK (level IN (1, 2, 3)),
    created_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    PRIMARY KEY (user_id, skill_id)
);

CREATE TABLE IF NOT EXISTS experience (
    id              SERIAL PRIMARY KEY,
    user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title           TEXT NOT NULL,
    company         TEXT NOT NULL,
    career_area     TEXT NOT NULL,
    employment_type TEXT NOT NULL CHECK (employment_type IN ('Full-time', 'Part-time', 'Contract', 'Self-employed', 'Internship / OJT')),
    location        TEXT NOT NULL DEFAULT '',
    start_month     TEXT NOT NULL,
    end_month       TEXT,
    description     TEXT NOT NULL DEFAULT '',
    created_at      TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS education (
    id          SERIAL PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    school      TEXT NOT NULL,
    degree      TEXT NOT NULL,
    field       TEXT NOT NULL DEFAULT '',
    start_year  INTEGER,
    end_year    INTEGER,
    description TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS projects (
    id          SERIAL PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title       TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    url         TEXT NOT NULL DEFAULT '',
    start_month TEXT,
    end_month   TEXT,
    created_at  TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS certifications (
    id             SERIAL PRIMARY KEY,
    user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    credential_id  INTEGER NOT NULL REFERENCES credentials(id),
    issuer         TEXT NOT NULL DEFAULT '',
    issued_month   TEXT,
    expires_month  TEXT,
    credential_ref TEXT NOT NULL DEFAULT '',
    url            TEXT NOT NULL DEFAULT '',
    created_at     TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    UNIQUE (user_id, credential_id)
);

CREATE TABLE IF NOT EXISTS certification_evidence (
    certification_id INTEGER PRIMARY KEY REFERENCES certifications(id) ON DELETE CASCADE,
    user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    file_id          TEXT NOT NULL UNIQUE,
    mime             TEXT NOT NULL CHECK (mime IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
    size             INTEGER NOT NULL,
    status           TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'returned')),
    review_note      TEXT NOT NULL DEFAULT '',
    reviewed_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at      TEXT,
    created_at       TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS posts (
    id            SERIAL PRIMARY KEY,
    author_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body          TEXT NOT NULL DEFAULT '',
    image_file_id TEXT REFERENCES files(id) ON DELETE SET NULL,
    link_url      TEXT NOT NULL DEFAULT '',
    repost_of     INTEGER REFERENCES posts(id) ON DELETE SET NULL,
    is_repost     INTEGER NOT NULL DEFAULT 0 CHECK (is_repost IN (0, 1)),
    hidden_at     TEXT,
    hidden_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at    TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    updated_at    TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS comments (
    id         SERIAL PRIMARY KEY,
    post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    author_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body       TEXT NOT NULL,
    hidden_at  TEXT,
    created_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS reactions (
    post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type       TEXT NOT NULL CHECK (type IN ('like', 'congrats', 'support', 'helpful', 'inspiring')),
    created_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    PRIMARY KEY (post_id, user_id)
);

CREATE TABLE IF NOT EXISTS reports (
    id          SERIAL PRIMARY KEY,
    reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_type TEXT NOT NULL CHECK (target_type IN ('post', 'comment', 'job', 'user', 'message')),
    target_id   INTEGER NOT NULL,
    reason      TEXT NOT NULL,
    details     TEXT NOT NULL DEFAULT '',
    status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'kept', 'removed')),
    handled_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
    handled_at  TEXT,
    created_at  TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    UNIQUE (reporter_id, target_type, target_id)
);

CREATE TABLE IF NOT EXISTS connections (
    id           SERIAL PRIMARY KEY,
    requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    addressee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
    created_at   TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    responded_at TEXT,
    CHECK (requester_id <> addressee_id)
);

CREATE TABLE IF NOT EXISTS conversations (
    id              SERIAL PRIMARY KEY,
    created_at      TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    last_message_at TEXT
);

CREATE TABLE IF NOT EXISTS conversation_members (
    conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    last_read_at    TEXT,
    PRIMARY KEY (conversation_id, user_id)
);

CREATE TABLE IF NOT EXISTS messages (
    id              SERIAL PRIMARY KEY,
    conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    sender_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body            TEXT NOT NULL,
    created_at      TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS notifications (
    id          SERIAL PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type        TEXT NOT NULL,
    actor_id    INTEGER REFERENCES users(id) ON DELETE CASCADE,
    entity_type TEXT NOT NULL DEFAULT '',
    entity_id   INTEGER,
    data        TEXT NOT NULL DEFAULT '{}',
    read_at     TEXT,
    created_at  TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS jobs (
    id          SERIAL PRIMARY KEY,
    poster_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    org_name    TEXT NOT NULL,
    title       TEXT NOT NULL,
    description TEXT NOT NULL,
    career_area TEXT NOT NULL,
    region      TEXT NOT NULL,
    location    TEXT NOT NULL DEFAULT '',
    work_mode   TEXT NOT NULL CHECK (work_mode IN ('onsite', 'hybrid', 'remote')),
    job_type    TEXT NOT NULL CHECK (job_type IN ('full_time', 'part_time', 'contract', 'internship')),
    min_years   DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (min_years >= 0),
    salary      TEXT NOT NULL DEFAULT '',
    closes_on   TEXT,
    status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
    hidden_at   TEXT,
    hidden_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at  TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    updated_at  TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS job_skills (
    job_id    INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    skill_id  INTEGER NOT NULL REFERENCES skills(id),
    level     INTEGER NOT NULL CHECK (level IN (1, 2, 3)),
    essential INTEGER NOT NULL DEFAULT 1 CHECK (essential IN (0, 1)),
    PRIMARY KEY (job_id, skill_id)
);

CREATE TABLE IF NOT EXISTS job_credentials (
    job_id        INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    credential_id INTEGER NOT NULL REFERENCES credentials(id),
    mandatory     INTEGER NOT NULL DEFAULT 0 CHECK (mandatory IN (0, 1)),
    PRIMARY KEY (job_id, credential_id)
);

CREATE TABLE IF NOT EXISTS saved_jobs (
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    job_id     INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    PRIMARY KEY (user_id, job_id)
);

CREATE TABLE IF NOT EXISTS applications (
    id             SERIAL PRIMARY KEY,
    job_id         INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    applicant_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    note           TEXT NOT NULL DEFAULT '',
    snapshot       TEXT NOT NULL,
    match_score    INTEGER NOT NULL,
    status         TEXT NOT NULL DEFAULT 'received'
                   CHECK (status IN ('received', 'shortlisted', 'interview', 'not_selected', 'hired')),
    status_message TEXT NOT NULL DEFAULT '',
    withdrawn_at   TEXT,
    created_at     TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    updated_at     TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    UNIQUE (job_id, applicant_id)
);

CREATE TABLE IF NOT EXISTS job_invites (
    job_id     INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    alumni_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    invited_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    PRIMARY KEY (job_id, alumni_id)
);

CREATE TABLE IF NOT EXISTS resources (
    id            SERIAL PRIMARY KEY,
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
    created_at    TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    updated_at    TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    CHECK ((kind = 'skill' AND skill_id IS NOT NULL AND credential_id IS NULL)
        OR (kind = 'credential' AND credential_id IS NOT NULL AND skill_id IS NULL)
        OR (kind = 'experience' AND skill_id IS NULL AND credential_id IS NULL))
);

CREATE TABLE IF NOT EXISTS plans (
    id           SERIAL PRIMARY KEY,
    user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    job_id       INTEGER REFERENCES jobs(id) ON DELETE SET NULL,
    title        TEXT NOT NULL,
    weekly_hours INTEGER NOT NULL DEFAULT 6 CHECK (weekly_hours BETWEEN 1 AND 40),
    started_on   TEXT NOT NULL,
    created_at   TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    updated_at   TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS plan_items (
    id            SERIAL PRIMARY KEY,
    plan_id       INTEGER NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
    position      INTEGER NOT NULL,
    kind          TEXT NOT NULL CHECK (kind IN ('skill', 'credential', 'experience')),
    skill_id      INTEGER REFERENCES skills(id) ON DELETE SET NULL,
    credential_id INTEGER REFERENCES credentials(id) ON DELETE SET NULL,
    career_area   TEXT,
    label         TEXT NOT NULL,
    tag           TEXT NOT NULL DEFAULT '',
    have          DOUBLE PRECISION NOT NULL DEFAULT 0,
    need          DOUBLE PRECISION NOT NULL DEFAULT 0,
    resource_id   INTEGER REFERENCES resources(id) ON DELETE SET NULL,
    hours         INTEGER,
    weeks         INTEGER NOT NULL DEFAULT 1,
    status        TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'doing', 'done', 'skipped')),
    done_at       TEXT,
    UNIQUE (plan_id, position)
);

CREATE TABLE IF NOT EXISTS mentor_settings (
    user_id      INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    accepting    INTEGER NOT NULL DEFAULT 1 CHECK (accepting IN (0, 1)),
    max_mentees  INTEGER NOT NULL DEFAULT 2 CHECK (max_mentees BETWEEN 1 AND 10),
    availability TEXT NOT NULL DEFAULT '',
    about        TEXT NOT NULL DEFAULT '',
    updated_at   TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS mentor_topics (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    topic   TEXT NOT NULL,
    PRIMARY KEY (user_id, topic)
);

CREATE TABLE IF NOT EXISTS mentorships (
    id               SERIAL PRIMARY KEY,
    mentee_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    mentor_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    topic            TEXT NOT NULL,
    message          TEXT NOT NULL,
    status           TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled', 'ended')),
    response_message TEXT NOT NULL DEFAULT '',
    created_at       TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    responded_at     TEXT,
    ended_at         TEXT,
    CHECK (mentee_id <> mentor_id)
);

CREATE TABLE IF NOT EXISTS mentorship_sessions (
    id               SERIAL PRIMARY KEY,
    mentorship_id    INTEGER NOT NULL REFERENCES mentorships(id) ON DELETE CASCADE,
    proposed_by      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    scheduled_at     TEXT NOT NULL,
    duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (duration_minutes BETWEEN 15 AND 240),
    mode             TEXT NOT NULL CHECK (mode IN ('online', 'in_person')),
    location         TEXT NOT NULL DEFAULT '',
    agenda           TEXT NOT NULL DEFAULT '',
    status           TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'confirmed', 'cancelled', 'done')),
    created_at       TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    updated_at       TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS tracer_responses (
    user_id           INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    answers           TEXT NOT NULL,
    employment_status TEXT NOT NULL,
    submitted_at      TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    updated_at        TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS announcements (
    id         SERIAL PRIMARY KEY,
    author_id  INTEGER REFERENCES users(id) ON DELETE SET NULL,
    title      TEXT NOT NULL,
    body       TEXT NOT NULL,
    audience   TEXT NOT NULL DEFAULT 'all' CHECK (audience IN ('all', 'alumni', 'employer')),
    link_url   TEXT NOT NULL DEFAULT '',
    show_until TEXT,
    created_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    updated_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS events (
    id          SERIAL PRIMARY KEY,
    author_id   INTEGER REFERENCES users(id) ON DELETE SET NULL,
    title       TEXT NOT NULL,
    description TEXT NOT NULL,
    starts_at   TEXT NOT NULL,
    ends_at     TEXT,
    location    TEXT NOT NULL DEFAULT '',
    link_url    TEXT NOT NULL DEFAULT '',
    audience    TEXT NOT NULL DEFAULT 'all' CHECK (audience IN ('all', 'alumni', 'employer')),
    capacity    INTEGER CHECK (capacity IS NULL OR capacity > 0),
    created_at  TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    updated_at  TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    CHECK (ends_at IS NULL OR ends_at >= starts_at)
);

CREATE TABLE IF NOT EXISTS event_rsvps (
    event_id   INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status     TEXT NOT NULL CHECK (status IN ('going', 'interested')),
    created_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    updated_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    PRIMARY KEY (event_id, user_id)
);

CREATE TABLE IF NOT EXISTS understanding_checks (
    id         SERIAL PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    job_id     INTEGER NOT NULL,
    item_key   TEXT NOT NULL,
    item_label TEXT NOT NULL,
    answer     TEXT NOT NULL CHECK (answer IN ('met', 'unmet', 'unknown')),
    actual     TEXT NOT NULL CHECK (actual IN ('met', 'unmet', 'unknown')),
    correct    INTEGER NOT NULL CHECK (correct IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS evaluation_feedback (
    user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    q1         INTEGER NOT NULL CHECK (q1 BETWEEN 1 AND 4),
    q2         INTEGER NOT NULL CHECK (q2 BETWEEN 1 AND 4),
    q3         INTEGER NOT NULL CHECK (q3 BETWEEN 1 AND 4),
    q4         INTEGER NOT NULL CHECK (q4 BETWEEN 1 AND 4),
    q5         INTEGER NOT NULL CHECK (q5 BETWEEN 1 AND 4),
    q6         INTEGER NOT NULL CHECK (q6 BETWEEN 1 AND 4),
    comment    TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS eval_cases (
    id               SERIAL PRIMARY KEY,
    alumni_id        INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    profile_json     TEXT NOT NULL,
    pool_json        TEXT NOT NULL,
    skillbridge_json TEXT NOT NULL,
    baseline_json    TEXT NOT NULL,
    weights_json     TEXT NOT NULL,
    accessible_jobs  INTEGER NOT NULL,
    created_by       INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at       TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS eval_ratings (
    case_id     INTEGER NOT NULL REFERENCES eval_cases(id) ON DELETE CASCADE,
    reviewer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    job_id      INTEGER NOT NULL,
    relevant    INTEGER NOT NULL CHECK (relevant IN (0, 1)),
    created_at  TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    updated_at  TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    PRIMARY KEY (case_id, reviewer_id, job_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_announcements_until ON announcements(show_until);
CREATE INDEX IF NOT EXISTS idx_applications_applicant ON applications(applicant_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_action ON audit_log(action);
CREATE INDEX IF NOT EXISTS idx_audit_log_actor ON audit_log(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_created ON audit_log(created_at);
CREATE INDEX IF NOT EXISTS idx_comments_post ON comments(post_id, created_at);
CREATE INDEX IF NOT EXISTS idx_connections_addressee ON connections(addressee_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_connections_pair ON connections (LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id));
CREATE INDEX IF NOT EXISTS idx_connections_requester ON connections(requester_id, status);
CREATE INDEX IF NOT EXISTS idx_conversation_members_user ON conversation_members(user_id);
CREATE INDEX IF NOT EXISTS idx_education_user ON education(user_id);
CREATE INDEX IF NOT EXISTS idx_email_outbox_to ON email_outbox(to_email, created_at);
CREATE INDEX IF NOT EXISTS idx_email_tokens_user ON email_tokens(user_id, kind);
CREATE INDEX IF NOT EXISTS idx_employer_invites_accepted ON employer_invites(accepted_user_id);
CREATE INDEX IF NOT EXISTS idx_employer_invites_email ON employer_invites(email);
CREATE INDEX IF NOT EXISTS idx_eval_ratings_reviewer ON eval_ratings(reviewer_id, case_id);
CREATE INDEX IF NOT EXISTS idx_event_rsvps_user ON event_rsvps(user_id);
CREATE INDEX IF NOT EXISTS idx_events_start ON events(starts_at);
CREATE INDEX IF NOT EXISTS idx_evidence_status ON certification_evidence(status, created_at);
CREATE INDEX IF NOT EXISTS idx_evidence_user ON certification_evidence(user_id);
CREATE INDEX IF NOT EXISTS idx_experience_user ON experience(user_id);
CREATE INDEX IF NOT EXISTS idx_job_invites_alumni ON job_invites(alumni_id);
CREATE INDEX IF NOT EXISTS idx_jobs_open ON jobs(status, created_at);
CREATE INDEX IF NOT EXISTS idx_jobs_poster ON jobs(poster_id);
CREATE INDEX IF NOT EXISTS idx_login_attempts_email ON login_attempts(email, created_at);
CREATE INDEX IF NOT EXISTS idx_mentorships_mentee ON mentorships(mentee_id, status);
CREATE INDEX IF NOT EXISTS idx_mentorships_mentor ON mentorships(mentor_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_mentorships_open_pair ON mentorships(mentee_id, mentor_id) WHERE status IN ('pending', 'accepted');
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id, created_at);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_plan_items_plan ON plan_items(plan_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_plans_user_job ON plans(user_id, job_id) WHERE job_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_posts_author ON posts(author_id, created_at);
CREATE INDEX IF NOT EXISTS idx_posts_created ON posts(created_at);
CREATE INDEX IF NOT EXISTS idx_projects_user ON projects(user_id);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status, created_at);
CREATE INDEX IF NOT EXISTS idx_resources_credential ON resources(credential_id);
CREATE INDEX IF NOT EXISTS idx_resources_skill ON resources(skill_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_resources_title ON resources(kind, COALESCE(skill_id, 0), COALESCE(credential_id, 0), title);
CREATE INDEX IF NOT EXISTS idx_sessions_mentorship ON mentorship_sessions(mentorship_id, scheduled_at);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sign_in_challenges_user ON sign_in_challenges(user_id);
CREATE INDEX IF NOT EXISTS idx_trusted_devices_user ON trusted_devices(user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_understanding_item ON understanding_checks(user_id, job_id, item_key);
CREATE INDEX IF NOT EXISTS idx_understanding_user ON understanding_checks(user_id, id);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role, status);
CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);

-- Append-only audit log triggers
CREATE OR REPLACE FUNCTION audit_log_immutable() RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Audit log entries cannot be deleted.';
    END IF;
    RAISE EXCEPTION 'Audit log entries cannot be changed.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_log_no_delete ON audit_log;
CREATE TRIGGER audit_log_no_delete BEFORE DELETE ON audit_log
    FOR EACH ROW EXECUTE FUNCTION audit_log_immutable();

DROP TRIGGER IF EXISTS audit_log_no_update ON audit_log;
CREATE TRIGGER audit_log_no_update BEFORE UPDATE ON audit_log
    FOR EACH ROW EXECUTE FUNCTION audit_log_immutable();
