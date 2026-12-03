-- Role-specific features: alumni can let employers find them, and employers can invite them to apply.

-- off until the graduate turns it on; only then do employers see them in "Find candidates"
ALTER TABLE profiles ADD COLUMN open_to_work INTEGER NOT NULL DEFAULT 0 CHECK (open_to_work IN (0, 1));

CREATE TABLE job_invites (
    job_id     INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    alumni_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    invited_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (job_id, alumni_id)
);
CREATE INDEX idx_job_invites_alumni ON job_invites(alumni_id);
