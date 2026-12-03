# Features: done, not done, known limits

Implementation inventory updated 2026-12-03. This list describes implemented features, not a production certification. See the system audit report for measured test results and remaining deployment blockers.

## Done

| Area | Done |
|---|---|
| Guest preview | Visitors can look around without an account: the Community feed (and single posts with their comments), jobs with search and full job pages, and events and announcements meant for everyone. A Preview label and note explain it. Any action that needs an account (react, comment, share, post, apply, save, report, open a profile, People, Messages, Search) opens a "Join Skillbridge to continue" window with Create an account / Sign in; signing in from it returns to that action. Profiles and the people directory stay members-only. |
| Accounts | Join as a graduate (any school, any degree program) or employer, email confirmation, required sign-up details for graduates in three checked parts (name, date of birth with an 18+ check, mobile number, present address; school, degree program, year, student ID; employment status and present job, career goal, 1 to 3 career areas, preferred places) with the app closed until they are sent, a one-time welcome message after signing up, details kept up to date in Settings, career services verifies or sends back, sign in/out, two-step sign-in (a 6-digit code emailed on devices that are not trusted, trust a device for 90 days, forget trusted devices in Settings), lockout after 5 failed sign-ins, forgot/reset password, change password. Admins created by a script. |
| Profiles | Photo and cover upload, intro, About, experience with career area, education, skills with levels, certificates and licences (matched to the catalogue), projects, career preferences, "none yet" flags, profile strength, public `/u/<name>` page for signed-in members. |
| Feed | Text, image and link posts, 5 reactions, comments, sharing with a note, delete your own, report, ranking by recency + connections + engagement, From career services panel. |
| People | Connect, accept, ignore, withdraw, remove; suggestions with reasons; graduate directory with 6 filters and pages. |
| Messages | One-to-one chat, live updates (Server-Sent Events), unread badges, rules for who may message whom. |
| Notifications | 16 kinds, live badge, mark all read. |
| Jobs | Verified employers post, edit, close/reopen (alumni and career services cannot post); search and 6 filters; save; apply with a snapshot preview and consent; withdraw; applicant pipeline with status messages, notifications and emails; strong-match alerts when a job is posted. |
| Matching | The proposal's rules (skills 50 / credentials 20 / experience 20 / preferences 10, essential ×2, partial level credit, required credentials flagged and ranked lower, unknown vs missing with "up to", absent parts rescaled, experience only in the job's career area). Weights adjustable by career services. |
| Skill gap | Gaps in priority order, points each would add, reviewed resource for each, unknowns to fill in. |
| Development plans | Steps from a job's gaps with reviewed resources, partial effort for partly held skills, target dates from weekly hours, doing / done / skip, add finished items to the profile. |
| Mentorship | Mentor settings (topics, availability, capacity), ranked mentor finder with reasons, requests, accept/decline with a note, cancel, end, session proposals (Philippine time, online/in person), confirm, cancel, mark done, emails and notifications. |
| Search | People, jobs and posts in one search, with type tabs. |
| Tracer survey | CHED-based questions with follow-ups, yearly reminder, employment status on the profile; admin results by batch and degree program with small-group suppression; CSV download. |
| Announcements and events | Admin create/edit/remove, audiences, end dates; feed panel and Events page. |
| Career services | Overview statistics, verification queue, users (suspend/reinstate, change role), reports queue (keep/remove), hide posts and jobs, catalogue (skills, credentials review, learning resources), match weights, sent-emails inbox. |
| Role-specific UI | Each role has its own header sections, starting page (Community, Hiring or Dashboard), header label, and community side panel. Role-only sections answer "not found" to others: My Career and Open to opportunities (alumni), Hiring dashboard and Find candidates with Invite to apply (employers), the admin area (career services). |
| Every field | 20 career areas (from accounting and healthcare to construction, BPO and public safety), degree program suggestions with free entry, and a starter catalogue of 91 skills, 20 licences and certificates (PRC boards, TESDA NCs, civil service) and a learning resource for each. Demo graduates and employers from nursing, accountancy, teaching, hospitality, BPO, criminology, marketing, civil engineering, psychology and medical technology. |
| Own look | White and green, flat (no gradients): white header (tab bar on phones), green only for actions and the current page, one card radius with hairline borders, one typeface with a clear size scale, silhouette default avatars, profile card with an experience timeline and skill level bars, own names (Community, People, Share, Profile checklist). |
| Security | Date of birth, mobile number and student ID encrypted in the database (AES-256-GCM, key kept outside the database: `DATA_ENCRYPTION_KEY` or `data/encryption.key`). Audit log of sign-ins, security events and every career services decision at Admin → Audit log (search, filter by kind, 50 per page); entries cannot be changed or deleted. |
| Quality | Server-side validation on every form, ownership checks on every action, uploads checked by content, accessibility checked with axe on every main page (WCAG 2.1 AA, no serious issues), no sideways scrolling at phone width, demo data for every role, user guides, schema document. |

## Deployment work and later features

| Item | Why it matters / how it would work |
|---|---|
| Real email delivery | Built in; set `SMTP_HOST` and the other mail settings. Until then emails stay in `/dev/mailbox`. |
| Putting it online | PostgreSQL integration is implemented. Hosting still needs HTTPS, persistent uploads, a retained encryption key, SMTP, verified database TLS, backups, and patched dependencies. |
| Event RSVPs and calendar files | Implemented: going/interested responses, capacity checks, calendar export and attendee reports. |
| Link previews | Implemented: server-fetched title/description with address filtering and cached results. |
| Read receipts and typing indicators | Implemented, with a member preference. |
| Evidence review | Implemented: certificate uploads, owner/admin access and review decisions. |
| Employer invitations | Implemented: career services invitations and employer onboarding. |
| Faculty reports and the research evaluation module | Implemented: role-specific reports, consent, understanding checks, feedback and blinded ratings. |
| Download or delete my data | Implemented in Settings. |
| Dark mode | Implemented through the theme setting. |

## Known limits

- **Learning resources are placeholders.** The starter resources come from the proposal and are marked reviewed so the demo can suggest them. Career services should confirm providers and costs (Admin → Catalogue → Learning resources) before real use.
- **Live updates need one server process.** Chat and badges update through an in-memory event bus, which works with `npm run dev` or `npm start` on one machine. Running several server copies would need a shared message broker.
- **Search is simple text matching.** It finds words anywhere in names, headlines, skills, organizations, job titles and post text, without typo tolerance or relevance ranking beyond "names first".
- **Mentors are suggested by batch.** Graduates of the same batch or earlier are suggested; someone who graduated later but has more experience is not.
- **Tracer CSV is aggregated.** It never lists individual answers; small groups are left out, so totals across rows can be lower than the number of responses.
- **The `legacy/` folder** holds the original clone's code for reference only. Nothing uses it and it can be deleted.
