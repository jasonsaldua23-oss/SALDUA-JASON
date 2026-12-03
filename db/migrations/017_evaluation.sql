-- The research evaluation (Skillbridge 2.0 proposal, objectives 6 and 7; skillbridge-v2/src/Evaluation.php).
--
-- Objective 6, recommendation relevance: for each consenting graduate a case snapshots the five jobs Skillbridge ranks
-- first and the five a documented baseline ranks first. Both lists are pooled and shuffled, so research reviewers rate
-- each job (relevant or not) without knowing which method suggested it. Precision@5 is the share of a method's five
-- jobs rated relevant. Targets: 100 complete paired cases, precision@5 of 0.80, and 0.10 above the baseline.
--
-- Objective 7, alumni evaluations: a consenting graduate answers an understanding check on a match explanation
-- (is each requirement met, not met or unknown?) and a short feedback questionnaire. Targets: 120 evaluations from
-- 150 recruited graduates, with at least 80% reading their first explanation correctly.
--
-- Only graduates who agreed to take part are used. Withdrawing later takes their case out of the results and away
-- from reviewers (the rows stay, so the decision can be audited, but are never shown or counted).

ALTER TABLE profiles ADD COLUMN research_consent INTEGER NOT NULL DEFAULT 0 CHECK (research_consent IN (0, 1));
ALTER TABLE profiles ADD COLUMN research_consent_at TEXT;      -- when they last joined or left

-- one row per question answered; a check is the set of questions about one job's explanation
CREATE TABLE understanding_checks (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    job_id      INTEGER NOT NULL,                 -- no foreign key: the answers stay if the job is removed
    item_key    TEXT NOT NULL,                    -- e.g. skill:12, credential:3, experience:Healthcare & Nursing
    item_label  TEXT NOT NULL,
    answer      TEXT NOT NULL CHECK (answer IN ('met', 'unmet', 'unknown')),
    actual      TEXT NOT NULL CHECK (actual IN ('met', 'unmet', 'unknown')),   -- what the explanation said at the time
    correct     INTEGER NOT NULL CHECK (correct IN (0, 1)),
    created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_understanding_user ON understanding_checks(user_id, id);
CREATE UNIQUE INDEX idx_understanding_item ON understanding_checks(user_id, job_id, item_key);

-- sent once; each answer is 1 (strongly disagree) to 4 (strongly agree)
CREATE TABLE evaluation_feedback (
    user_id     INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    q1          INTEGER NOT NULL CHECK (q1 BETWEEN 1 AND 4),
    q2          INTEGER NOT NULL CHECK (q2 BETWEEN 1 AND 4),
    q3          INTEGER NOT NULL CHECK (q3 BETWEEN 1 AND 4),
    q4          INTEGER NOT NULL CHECK (q4 BETWEEN 1 AND 4),
    q5          INTEGER NOT NULL CHECK (q5 BETWEEN 1 AND 4),
    q6          INTEGER NOT NULL CHECK (q6 BETWEEN 1 AND 4),
    comment     TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- one case per graduate, a snapshot: later profile or job changes do not alter what reviewers rate
CREATE TABLE eval_cases (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    alumni_id        INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    profile_json     TEXT NOT NULL,               -- the anonymous profile reviewers see (no name, email or ID number)
    pool_json        TEXT NOT NULL,               -- both lists together, shuffled: the jobs reviewers rate
    skillbridge_json TEXT NOT NULL,               -- job ids Skillbridge ranked first (5)
    baseline_json    TEXT NOT NULL,               -- job ids the baseline ranked first (5)
    weights_json     TEXT NOT NULL,               -- the frozen match weights used
    accessible_jobs  INTEGER NOT NULL,            -- live jobs with no required credential known to be missing
    created_by       INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE eval_ratings (
    case_id     INTEGER NOT NULL REFERENCES eval_cases(id) ON DELETE CASCADE,
    reviewer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    job_id      INTEGER NOT NULL,
    relevant    INTEGER NOT NULL CHECK (relevant IN (0, 1)),
    created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (case_id, reviewer_id, job_id)
);
CREATE INDEX idx_eval_ratings_reviewer ON eval_ratings(reviewer_id, case_id);

-- settings.match_weights_frozen_at (added by the app when career services freezes the weights): while it is set the
-- weights cannot change, so the method being evaluated stays the same for every case.
