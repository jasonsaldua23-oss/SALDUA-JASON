-- Career services invites employer organizations by email.
-- The emailed link (/join/<token>) opens a sign-up form for that email address. Because career services chose the
-- organization and the link proves the address, the employer skips email confirmation and the verification queue:
-- their account is verified as soon as they send their organization's details (logged as the inviter's decision).
-- A link works for 14 days and once; sending it again makes a new link and the old one stops working.

CREATE TABLE employer_invites (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    email            TEXT NOT NULL COLLATE NOCASE,
    org_name         TEXT NOT NULL,
    message          TEXT NOT NULL DEFAULT '',        -- a personal note from career services, shown in the email
    token_hash       TEXT NOT NULL UNIQUE,            -- sha256 of the token in the emailed link
    invited_by       INTEGER REFERENCES users(id) ON DELETE SET NULL,
    expires_at       TEXT NOT NULL,
    accepted_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    accepted_at      TEXT,
    revoked_at       TEXT,
    sent_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_employer_invites_email ON employer_invites(email);
CREATE INDEX idx_employer_invites_accepted ON employer_invites(accepted_user_id);
