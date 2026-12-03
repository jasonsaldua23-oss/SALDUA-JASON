# Database schema

Skillbridge uses PostgreSQL via `DATABASE_URL`. Active migrations live in `db/pg-migrations/` and are applied by `lib/db.ts` (`npm run db:migrate`, or automatically when the app starts). The earlier SQLite files in `db/migrations/` are historical references. The tables below describe the original modules; use `001_schema.sql` for the full current schema, including faculty/reviewer roles and later features. Migration `002_server_only_access.sql` enables RLS and revokes direct access from Supabase browser roles; the server connection retains owner access.

Conventions:

- Every timestamp is ISO-8601 UTC text (`2026-10-24T01:30:00.000Z`), so text comparison sorts correctly. Dates without a time are `YYYY-MM-DD`, months are `YYYY-MM`. Pages show times in Philippine time (UTC+8).
- Lists of choices are text columns with a `CHECK` constraint.
- PostgreSQL enforces foreign keys. Ownership relationships use the cascade or nullification behavior defined in the active migration.
- `*` marks the primary key. **FK** means "linked to".

## Accounts (`002_accounts.sql`, `003_alumni_only.sql`, `014_signup_details.sql`, `015_security.sql`)

| Table | Columns | Notes |
|---|---|---|
| `users` | id\*, email (unique), password_hash, role, first_name, last_name, slug (unique), status, email_verified_at, submitted_at, verified_at, verified_by FK users, rejection_reason, last_seen_at, welcome_pending | role: `alumni`, `employer`, `admin` (triggers refuse `student`). status: `unverified_email` → `onboarding` → `pending` → `active`, or `rejected` / `suspended`. welcome_pending is 1 for people who joined through the sign-up form, until the one-time welcome has been shown; accounts made by scripts and seeds start at 0. |
| `sessions` | id\* (sha-256 of the cookie token), user_id FK, expires_at, user_agent, ip | The token itself is never stored. |
| `email_tokens` | id\*, user_id FK, kind (`verify` / `reset`), token_hash, expires_at, used_at | One-time links. |
| `login_attempts` | id\*, email, ip, success, created_at | Lockout: 5 failures in 15 minutes. |
| `email_outbox` | id\*, to_email, subject, body_text, sent_at, error | Every email sent; the local inbox at `/dev/mailbox`. |
| `sign_in_challenges` | id\* (sha-256 of the `sb_signin` cookie token), user_id FK, code_hash, next_path, attempts, sent_at, expires_at | Two-step sign-in: a sign-in on a device that is not trusted waits here for its emailed 6-digit code (10 minutes, 5 tries). The code is stored only as a hash. |
| `trusted_devices` | id\* (sha-256 of the `sb_device` cookie token), user_id FK, user_agent, created_at, expires_at | Browsers where the person typed a code and chose to be trusted for 90 days. A password change forgets the others, a reset forgets all. |
| `audit_log` | id\*, created_at, actor_id, actor_name, actor_email, action, target_type, target_id, target_label, details, ip | Sign-ins, security events and every career services decision (`AUDIT_ACTIONS` in `lib/audit.ts`), read at `/admin/audit`. Triggers refuse any UPDATE or DELETE. actor_id has no foreign key, so entries outlive accounts. |

## Profiles (`002`, `004_profiles.sql`, `011_campus.sql`, `014_signup_details.sql`)

| Table | Columns | Notes |
|---|---|---|
| `profiles` | user_id\* FK, id_number, school, program (degree program; was `specialization` before `013_all_graduates.sql`), grad_year, headline, about, location, photo_file_id FK files, banner_file_id FK files, no_experience, no_certifications, employment_status, open_to_work, birth_date, mobile, job_title, employer_name, career_goal | The `no_*` flags mean "none yet" (not "not filled in"). Sign-up details (014), required from every new graduate: birth_date (`YYYY-MM-DD`; the age is worked out, never stored), mobile (`+639XXXXXXXXX` or another country's number), location (present city and province), employment_status, job_title and employer_name (empty when looking for work) and career_goal (the job they are aiming for). Only the graduate and career services see birth date, mobile and employment. employment_status is set at sign-up and kept current by the tracer survey and Settings. open_to_work (off by default) lets employers find the graduate in "Find candidates". |
| `employer_profiles` | user_id\* FK, org_name, industry, website, region, about, contact_title | |
| `experience` | id\*, user_id FK, title, company, career_area, employment_type, location, start_month, end_month (NULL = current), description | career_area decides which jobs the years count toward. |
| `education` | id\*, user_id FK, school, degree, field, start_year, end_year, description | The verified degree (school and program) comes from `profiles`. |
| `user_skills` | user_id\* FK, skill_id\* FK skills, level (1 Basic, 2 Working, 3 Advanced) | |
| `certifications` | id\*, user_id FK, credential_id FK credentials, issuer, issued_month, expires_month, credential_ref, url | One per credential per person. |
| `projects` | id\*, user_id FK, title, description, url, start_month, end_month | |
| `career_interests` | user_id\* FK, career_area\* | Private; used by matching. |
| `preferred_regions` | user_id\* FK, region\* | Private; used by matching. |
| `files` | id\* (random), owner_id FK, kind, mime, size | The bytes live in `data/uploads/`, served by `/api/files/[id]` to signed-in members. |

## Catalogue and settings (`001_foundation.sql`, `009_plans.sql`)

| Table | Columns | Notes |
|---|---|---|
| `skills` | id\*, name (unique, any case), category, active | Retired skills (`active = 0`) cannot be chosen again. |
| `credentials` | id\*, name, normalized_name (unique), active, created_by FK users | normalized_name ignores case, spacing and punctuation. created_by is NULL for reviewed entries. |
| `resources` | id\*, kind (`skill` / `credential` / `experience`), skill_id FK, credential_id FK, title, provider, format, cost, url, hours, reviewed | Only `reviewed = 1` is suggested to alumni. |
| `settings` | key\*, value | `match_weights` as JSON, e.g. `{"skills":50,"cred":20,"exp":20,"pref":10}`. |

## Feed (`005_feed.sql`)

| Table | Columns | Notes |
|---|---|---|
| `posts` | id\*, author_id FK, body, image_file_id FK files, link_url, repost_of FK posts, is_repost, hidden_at, hidden_by FK users | hidden_at is set by career services. |
| `reactions` | post_id\* FK, user_id\* FK, type | type: `like`, `congrats`, `support`, `helpful`, `inspiring`. One per person per post. |
| `comments` | id\*, post_id FK, author_id FK, body, hidden_at | |
| `reports` | id\*, reporter_id FK, target_type, target_id, reason, details, status, handled_by FK, handled_at | target_type: `post`, `comment`, `job`, `user`, `message`. status: `open`, `kept`, `removed`. One per person per item. |
| `notifications` | id\*, user_id FK, type, actor_id FK, entity_type, entity_id, data (JSON), read_at | |

## Network and messaging (`006_network.sql`, `007_messaging.sql`)

| Table | Columns | Notes |
|---|---|---|
| `connections` | id\*, requester_id FK, addressee_id FK, status (`pending` / `accepted`), responded_at | A unique index on the unordered pair allows one link per two people. |
| `conversations` | id\*, last_message_at | |
| `conversation_members` | conversation_id\* FK, user_id\* FK, last_read_at | Unread = messages after last_read_at. |
| `messages` | id\*, conversation_id FK, sender_id FK, body | |

## Jobs (`008_jobs.sql`)

| Table | Columns | Notes |
|---|---|---|
| `jobs` | id\*, poster_id FK, org_name, title, description, career_area, region, location, work_mode, job_type, min_years, salary, closes_on, status, hidden_at, hidden_by FK | work_mode: `onsite`, `hybrid`, `remote`. job_type: `full_time`, `part_time`, `contract`, `internship`. Open = status `open`, not hidden, not past closes_on. |
| `job_skills` | job_id\* FK, skill_id\* FK, level, essential | Essential skills count double. |
| `job_credentials` | job_id\* FK, credential_id\* FK, mandatory | |
| `saved_jobs` | user_id\* FK, job_id\* FK | |
| `job_invites` | job_id\* FK, alumni_id\* FK users, invited_by FK users, created_at | An employer invited an open-to-opportunities graduate to apply (`012_roles.sql`). One per job per graduate. |
| `applications` | id\*, job_id FK, applicant_id FK, note, snapshot (JSON), match_score, status, status_message, withdrawn_at | One per job per person (re-applying after withdrawing reuses the row). snapshot is exactly what the employer sees. status: `received`, `shortlisted`, `interview`, `not_selected`, `hired`. |

## Development plans (`009_plans.sql`)

| Table | Columns | Notes |
|---|---|---|
| `plans` | id\*, user_id FK, job_id FK (NULL if the job is deleted), title, weekly_hours, started_on | One plan per person per job. |
| `plan_items` | id\*, plan_id FK, position, kind, skill_id FK, credential_id FK, career_area, label, tag, have, need, resource_id FK resources, hours, weeks, status | status: `todo`, `doing`, `done`, `skipped`. Target dates are computed from started_on, weekly_hours and the hours of the steps before. |

## Mentorship (`010_mentorship.sql`)

| Table | Columns | Notes |
|---|---|---|
| `mentor_settings` | user_id\* FK, accepting, max_mentees, availability, about | |
| `mentor_topics` | user_id\* FK, topic\* | |
| `mentorships` | id\*, mentee_id FK, mentor_id FK, topic, message, status, response_message, responded_at, ended_at | status: `pending`, `accepted`, `declined`, `cancelled`, `ended`. One open (pending or accepted) per pair. |
| `mentorship_sessions` | id\*, mentorship_id FK, proposed_by FK, scheduled_at, duration_minutes, mode (`online` / `in_person`), location, agenda, status | status: `proposed`, `confirmed`, `cancelled`, `done`. |

## Campus (`011_campus.sql`)

| Table | Columns | Notes |
|---|---|---|
| `tracer_responses` | user_id\* FK, answers (JSON), employment_status, submitted_at, updated_at | Only questions that applied are stored. Reported in aggregate only (groups of 5 or more). |
| `announcements` | id\*, author_id FK, title, body, audience (`all` / `alumni` / `employer`), link_url, show_until | Shown through show_until (NULL = until removed). |
| `events` | id\*, author_id FK, title, description, starts_at, ends_at, location, link_url, audience | |

## How the main parts connect

```
users ─┬─ profiles / employer_profiles ─ files
       ├─ experience, education, user_skills ─ skills, certifications ─ credentials, projects
       ├─ posts ─ reactions, comments           reports ─▶ any post, comment, job, user or message
       ├─ connections ◀▶ users                  conversations ─ conversation_members, messages
       ├─ jobs ─ job_skills, job_credentials ─ applications ◀─ users (applicants)
       │                                      └ saved_jobs
       ├─ plans ─ plan_items ─ resources ─ skills / credentials
       ├─ mentor_settings, mentor_topics ─ mentorships ─ mentorship_sessions
       ├─ tracer_responses
       └─ notifications, sessions, email_tokens
```
