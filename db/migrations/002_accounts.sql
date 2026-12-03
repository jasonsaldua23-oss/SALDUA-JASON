-- Accounts, sessions, email tokens, login attempts, onboarding details and the email outbox.
--
-- Account status:
--   unverified_email -> onboarding (email confirmed) -> pending (details sent) -> active (approved by an admin)
--   rejected: an admin declined; the person can correct their details and send them again
--   suspended: blocked by an admin; cannot sign in

CREATE TABLE users (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    email             TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash     TEXT NOT NULL,
    role              TEXT NOT NULL CHECK (role IN ('student', 'alumni', 'employer', 'admin')),
    first_name        TEXT NOT NULL,
    last_name         TEXT NOT NULL,
    slug              TEXT NOT NULL UNIQUE,      -- public profile address: /u/<slug>
    status            TEXT NOT NULL DEFAULT 'unverified_email'
                      CHECK (status IN ('unverified_email', 'onboarding', 'pending', 'active', 'rejected', 'suspended')),
    email_verified_at TEXT,
    submitted_at      TEXT,                      -- when verification details were last sent
    verified_at       TEXT,
    verified_by       INTEGER REFERENCES users(id) ON DELETE SET NULL,
    rejection_reason  TEXT,
    last_seen_at      TEXT,
    created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_users_status ON users(status);

-- only a hash of the cookie token is stored, so a copied database cannot be used to sign in
CREATE TABLE sessions (
    id         TEXT PRIMARY KEY,                -- sha256 of the session token
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    user_agent TEXT,
    ip         TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE email_tokens (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind       TEXT NOT NULL CHECK (kind IN ('verify_email', 'reset_password')),
    token_hash TEXT NOT NULL UNIQUE,            -- sha256 of the token in the emailed link
    expires_at TEXT NOT NULL,
    used_at    TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_email_tokens_user ON email_tokens(user_id, kind);

CREATE TABLE login_attempts (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    email      TEXT NOT NULL COLLATE NOCASE,
    ip         TEXT,
    success    INTEGER NOT NULL CHECK (success IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_login_attempts_email ON login_attempts(email, created_at);

-- student and alumni details used for verification; the rest of the profile arrives with the profile pages
CREATE TABLE profiles (
    user_id        INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    id_number      TEXT,                        -- student or alumni ID number
    specialization TEXT,
    grad_year      INTEGER,                     -- graduation year (alumni) or expected graduation year (students)
    headline       TEXT NOT NULL DEFAULT '',
    updated_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE employer_profiles (
    user_id       INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    org_name      TEXT NOT NULL,
    industry      TEXT NOT NULL,
    website       TEXT NOT NULL DEFAULT '',
    region        TEXT NOT NULL,
    about         TEXT NOT NULL DEFAULT '',
    contact_title TEXT NOT NULL,                -- the position of the person who manages the account
    updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- every email the app sends is kept here; it is the local inbox when no mail server is set up
CREATE TABLE email_outbox (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    to_email   TEXT NOT NULL COLLATE NOCASE,
    subject    TEXT NOT NULL,
    body_text  TEXT NOT NULL,
    sent_at    TEXT,                            -- set when delivered through SMTP
    error      TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_email_outbox_to ON email_outbox(to_email, created_at);
