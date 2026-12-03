-- Proof of certificates and licences (Skillbridge 2.0 proposal: evidence review).
-- A graduate attaches a photo or PDF of a certificate or licence. Career services checks it against the details
-- given (name, issuer, number, dates) and approves it, or returns it with a note. An approved item shows
-- "Checked by career services" on the profile and in applications; the file itself is never shown to employers.
--
-- The file is stored in uploads/evidence/<file_id>.<ext>, outside the public folder, and served only to its owner
-- and career services (app/api/evidence/[id]). One proof per certificate: a new upload replaces the old one.

CREATE TABLE certification_evidence (
    certification_id INTEGER PRIMARY KEY REFERENCES certifications(id) ON DELETE CASCADE,
    user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    file_id          TEXT NOT NULL UNIQUE,            -- random, unguessable
    mime             TEXT NOT NULL CHECK (mime IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
    size             INTEGER NOT NULL,
    status           TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'returned')),
    review_note      TEXT NOT NULL DEFAULT '',        -- why it was returned (or a note with the approval)
    reviewed_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at      TEXT,
    created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_evidence_status ON certification_evidence(status, created_at);
CREATE INDEX idx_evidence_user ON certification_evidence(user_id);
