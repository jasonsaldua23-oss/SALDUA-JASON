-- Recent job searches per alumni user for Search-Based Content Filtering with Implicit Feedback and Time Decay.
-- Server-only access matches 002_server_only_access.sql (RLS enabled, no browser-role table privileges).

CREATE TABLE IF NOT EXISTS job_searches (
    id          SERIAL PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    query       TEXT NOT NULL DEFAULT '',
    career_area TEXT NOT NULL DEFAULT '',
    region      TEXT NOT NULL DEFAULT '',
    job_type    TEXT NOT NULL DEFAULT '' CHECK (job_type IN ('', 'full_time', 'part_time', 'contract', 'internship')),
    work_mode   TEXT NOT NULL DEFAULT '' CHECK (work_mode IN ('', 'onsite', 'hybrid', 'remote')),
    skill_id    INTEGER REFERENCES skills(id) ON DELETE SET NULL,
    created_at  TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE INDEX IF NOT EXISTS idx_job_searches_user_recent ON job_searches (user_id, created_at DESC, id DESC);

ALTER TABLE job_searches ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
    api_role TEXT;
BEGIN
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
            EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE %I.job_searches FROM %I', current_schema(), api_role);
            EXECUTE format('REVOKE ALL PRIVILEGES ON SEQUENCE %I.job_searches_id_seq FROM %I', current_schema(), api_role);
        END IF;
    END LOOP;
END $$;
