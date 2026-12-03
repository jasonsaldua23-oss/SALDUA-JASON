-- Sign-up details every graduate must give before using Skillbridge, and a one-time welcome after signing up.
--
-- profiles (graduates):
--   birth_date      YYYY-MM-DD; pages show the age worked out from it, so it never goes stale
--   mobile          contact number for career services, stored as +639XXXXXXXXX (or another country's +number)
--   job_title       present job, when employed or self-employed
--   employer_name   present employer or business, when employed or self-employed
--   career_goal     the job the graduate is aiming for (their preferred career path)
--   employment_status (added in 011) is now also set at sign-up; the tracer survey keeps it up to date
--   location (added in 004) holds the present city or municipality and province
--
-- users.welcome_pending: 1 for people who joined through the sign-up form, until the welcome message has been shown.
-- Accounts made by scripts, seeds and tests (and everyone who joined before this change) start at 0.

ALTER TABLE profiles ADD COLUMN birth_date TEXT;
ALTER TABLE profiles ADD COLUMN mobile TEXT;
ALTER TABLE profiles ADD COLUMN job_title TEXT;
ALTER TABLE profiles ADD COLUMN employer_name TEXT;
ALTER TABLE profiles ADD COLUMN career_goal TEXT;

ALTER TABLE users ADD COLUMN welcome_pending INTEGER NOT NULL DEFAULT 0 CHECK (welcome_pending IN (0, 1));
