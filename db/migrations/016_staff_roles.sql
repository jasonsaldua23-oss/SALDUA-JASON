-- migrate: foreign-keys-off
-- (lib/db.ts switches foreign keys off around this file, so dropping the old users table does not cascade-delete
-- the rows that refer to it; every reference is checked before the change is committed)
--
-- Two staff roles join alumni, employers and career services (admin):
--   faculty   read the graduate outcome reports and tracer results (aggregates only, small groups hidden)
--   reviewer  rate the blinded evaluation cases (research staff), and see nothing else
-- Career services creates both kinds of account; nobody can sign up as one.
--
-- SQLite cannot change a CHECK constraint, so the users table is rebuilt with the new list of roles. The old
-- 'student' role (refused by triggers since 003) is left out of the list, so those triggers are no longer needed.

CREATE TABLE users_new (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    email             TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash     TEXT NOT NULL,
    role              TEXT NOT NULL CHECK (role IN ('alumni', 'employer', 'admin', 'faculty', 'reviewer')),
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
    updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    welcome_pending   INTEGER NOT NULL DEFAULT 0 CHECK (welcome_pending IN (0, 1))
);

INSERT INTO users_new (id, email, password_hash, role, first_name, last_name, slug, status, email_verified_at, submitted_at,
                       verified_at, verified_by, rejection_reason, last_seen_at, created_at, updated_at, welcome_pending)
SELECT id, email, password_hash, CASE WHEN role = 'student' THEN 'alumni' ELSE role END, first_name, last_name, slug, status,
       email_verified_at, submitted_at, verified_at, verified_by, rejection_reason, last_seen_at, created_at, updated_at, welcome_pending
FROM users;

-- Keep the id counter where it was, so the id of a deleted account is never given to someone new
-- (the audit log refers to people by id).
INSERT INTO sqlite_sequence (name, seq)
SELECT 'users_new', 0 WHERE NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name = 'users_new');
UPDATE sqlite_sequence
SET seq = MAX(seq, COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'users'), 0), COALESCE((SELECT MAX(id) FROM users_new), 0))
WHERE name = 'users_new';

DROP TABLE users;
ALTER TABLE users_new RENAME TO users;

CREATE INDEX idx_users_status ON users(status);
CREATE INDEX idx_users_role ON users(role, status);
