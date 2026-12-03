-- Two-step sign-in, trusted devices and the audit log.
--
-- Two-step sign-in: after the right password on a device that is not trusted, Skillbridge emails a 6-digit code.
-- The sign-in finishes only when that code is typed in. A device can then be trusted for 90 days.
--
-- Encrypted personal details (no schema change): profiles.birth_date, profiles.mobile and profiles.id_number are
-- stored encrypted with AES-256-GCM ("enc:v1:..."), see lib/encryption.ts. Existing values are encrypted when the
-- app opens the database.

-- one open sign-in per person, waiting for its emailed code
CREATE TABLE sign_in_challenges (
    id          TEXT PRIMARY KEY,                -- sha256 of the random token in the person's sb_signin cookie
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code_hash   TEXT NOT NULL,                   -- sha256 of the challenge id and the code; the code itself is never stored
    next_path   TEXT NOT NULL,                   -- where the person goes once the code is right
    attempts    INTEGER NOT NULL DEFAULT 0,      -- wrong codes so far; the challenge is dropped after 5
    sent_at     TEXT NOT NULL,
    expires_at  TEXT NOT NULL
);
CREATE INDEX idx_sign_in_challenges_user ON sign_in_challenges(user_id);

-- browsers where the person confirmed a code and chose to be trusted: no code there until it expires
CREATE TABLE trusted_devices (
    id          TEXT PRIMARY KEY,                -- sha256 of the random token in the sb_device cookie
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_agent  TEXT,
    created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    expires_at  TEXT NOT NULL
);
CREATE INDEX idx_trusted_devices_user ON trusted_devices(user_id);

-- Who did what, and when: sign-ins and other security events, and every career services decision.
-- actor_* and target_label are copies taken at the time, so an entry still reads correctly after names change.
-- actor_id has no foreign key, so entries outlive the accounts they mention.
CREATE TABLE audit_log (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    actor_id      INTEGER,                       -- NULL when nobody was signed in (e.g. a failed sign-in)
    actor_name    TEXT,
    actor_email   TEXT,                          -- for failed sign-ins: the email that was typed
    action        TEXT NOT NULL,                 -- see AUDIT_ACTIONS in lib/audit.ts
    target_type   TEXT,                          -- user, post, job, report, skill, credential, resource, announcement, event, settings, tracer
    target_id     INTEGER,
    target_label  TEXT,
    details       TEXT,
    ip            TEXT
);
CREATE INDEX idx_audit_log_created ON audit_log(created_at);
CREATE INDEX idx_audit_log_action ON audit_log(action);
CREATE INDEX idx_audit_log_actor ON audit_log(actor_id);

-- the log can only grow: entries cannot be edited or removed, not even by the app
CREATE TRIGGER audit_log_no_update BEFORE UPDATE ON audit_log
BEGIN
    SELECT RAISE(ABORT, 'Audit log entries cannot be changed.');
END;

CREATE TRIGGER audit_log_no_delete BEFORE DELETE ON audit_log
BEGIN
    SELECT RAISE(ABORT, 'Audit log entries cannot be deleted.');
END;
