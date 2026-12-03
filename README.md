# Skillbridge

Career matching, networking and graduate tracing for graduates of **every degree program and career field**: nursing, education, accountancy, engineering, hospitality, criminology, business, IT, industrial technology and more, from any school. It started as a project for BIT alumni of Bulacan State University – Meneses Campus and now covers all graduates. It has the parts of a professional network (profiles, a community feed, connections, messages, jobs) and adds Skillbridge's own features: explained job matches, skill gaps turned into development plans, alumni mentorship, the graduate tracer survey, and announcements and events from career services.

Skillbridge has its own look, not a copy of any existing network: white and green, simple and flat (no gradients). A plain white header holds the sections (a white tab bar at the bottom on phones), green marks actions and the current page, cards share one corner radius with hairline borders, and things have their own names (Community, People, Share, Profile checklist).

Skillbridge is for **graduates only**: accounts are alumni, employers and career services (admins). There are no student accounts.

**Status:** see [the feature inventory](docs/features-status.md) for implemented functionality and [the audit report](docs/system-audit-2026-12-03.md) for verified behavior and remaining production blockers.

| Guide | For |
|---|---|
| [docs/user-guide-alumni.md](docs/user-guide-alumni.md) | Graduates |
| [docs/user-guide-employer.md](docs/user-guide-employer.md) | Employers |
| [docs/user-guide-career-services.md](docs/user-guide-career-services.md) | Career services (admins) |
| [docs/database-schema.md](docs/database-schema.md) | Developers: every table and how they connect |
| [docs/features-status.md](docs/features-status.md) | What is complete, what is not, known limits |

## Roles

Each role has its own sections in the header, its own starting page, a label next to the logo, and sections no other role can open (others get "not found").

| | Alumni (graduates) | Employers | Career services (admin) |
|---|---|---|---|
| Header label | "Graduate" | "Employer" | "Admin" |
| Starts on | Community | **Hiring** | **Dashboard** |
| Main sections | Community · People · Jobs · **My career** · Messages · Notifications | Community · **Hiring** · **Candidates** · Messages · Notifications | Community · **Dashboard** · Jobs · Messages · Notifications |
| Also in the account menu | My career · Development plans · Mentorship · Tracer survey · Events | Hiring · Find candidates · Events | Admin dashboard · Events |
| Only they have | My career hub; match scores, "Why this match" and skill gaps; applying; saved jobs; development plans; mentorship; tracer survey; connections; **Open to opportunities** | **Posting jobs**; Hiring dashboard with each job's applicant pipeline; **Find candidates** ranked for a job; **Invite to apply**; organization profile | Verifications, users, reports, moderation, catalogue, match weights, announcements, events, tracer results and CSV |
| Community side panel | Best match and employer invitations | Open jobs, applicants waiting for review | Verifications and open reports waiting |

Everyone can post in the community feed, message (within the rules), get notifications, search and see events.

## Requirements

- Node.js 22.12 or newer (tested on Node 24)
- Google Chrome (used by the browser tests)

A PostgreSQL database is required. Copy `.env.example` to `.env.local` and configure `DATABASE_URL` before running the app or scripts. Supabase's session pooler is supported. Keep the encryption key and uploaded files on persistent storage.

## Run locally

```bash
npm install
npm run seed      # migrates PostgreSQL and adds the catalogue and demo community; use a development database
npm run dev       # http://localhost:3000
```

### Fast mode (use this for demos)

`npm run dev` is for changing the code: it compiles each page the first time it is opened (1–4 seconds per page on a modest PC) and does not prefetch links, so moving around feels slow. To use Skillbridge at full speed, stop `npm run dev` (Ctrl+C) and run:

```bash
npm run app       # builds once (2–4 minutes), then serves at http://localhost:3000
```

Pages then open in about 0.1 second, links are prefetched, and a gold bar along the top shows the moment a click is registered. After changing code, run `npm run app` again.

### Demo accounts

Every demo account uses the password **`Skillbridge2026`**. Other demo alumni follow the pattern `firstname.lastname@demo.skillbridge.test`.

| Account | Email | What to try |
|---|---|---|
| Career services (admin) | `careers@demo.skillbridge.test` | Admin dashboard, reports, tracer results, announcements |
| Pia Aquino (alumna, BIT) | `pia.aquino@demo.skillbridge.test` | Showcase profile, My career, an employer invitation, 100% job match, development plan, mentorship with Nestor |
| Juan Dela Cruz (alumnus) | `juan.delacruz@demo.skillbridge.test` | Shortlisted application, waiting mentorship request |
| Nestor Pascual (alumnus, mentor) | `nestor.pascual@demo.skillbridge.test` | Mentor side: sessions with Pia |
| Grace Villareal (alumna, mentor) | `grace.villareal@demo.skillbridge.test` | A mentorship request to answer |
| Ramon Reyes, Bulacan Precision Works (employer) | `ramon.reyes@demo.skillbridge.test` | Hiring dashboard, applicants, Find candidates |
| Grace Tan, Northlink Manufacturing (employer) | `grace.tan@demo.skillbridge.test` | Posted jobs |
| Carmela Ocampo, Arkitekton Design Group (employer) | `carmela.ocampo@demo.skillbridge.test` | A CAD drafter job with an applicant |
| Carlo Mendoza (alumnus) | `carlo.mendoza@demo.skillbridge.test` | Waiting for verification |
| Maricel Santiago (BS Nursing) | `maricel.santiago@demo.skillbridge.test` | Shortlisted for a staff nurse job; mentor for new nurses |
| Lorenzo Dizon (BS Information Technology) | `lorenzo.dizon@demo.skillbridge.test` | Interview stage at a BPO; open to opportunities |
| Jasmine Cruz (BS Accountancy, mentor) | `jasmine.cruz@demo.skillbridge.test` | Accounting jobs and mentoring |
| Teresa Manalo, Bulacan Riverside Hospital (employer) | `teresa.manalo@demo.skillbridge.test` | Nurse and medical technologist jobs, Find candidates |
| Joanna Pineda, BrightPath Contact Solutions (employer) | `joanna.pineda@demo.skillbridge.test` | BPO and HR jobs with applicants |

Other graduates outside BIT: Rafael Gonzales (education), Kristine Mercado (hospitality), Daniel Ramirez (criminology), Patricia Lopez (marketing), Miguel Soriano (civil engineering), Angela Reyes (psychology), Sofia Medina (medical technology). Other employers: Victor Lim (accounting firm), Arturo Valdez (school), Elena Sy (hotel), Ronaldo Santos (construction).
| Liza Bautista, Northgate Electrical (employer) | `liza.bautista@demo.skillbridge.test` | Waiting for verification |

To create a real administrator (admins cannot sign up on the website):

```bash
npm run create-admin -- "First" "Last" careers@yourschool.edu.ph "AStrongPassword1"
```

### Emails without a mail server

Until `SMTP_HOST` is set, Skillbridge keeps every email (confirmation links, password resets, verification results, application updates, mentorship requests) in a local inbox at **`/dev/mailbox`**:

- with `npm run dev`, anyone can open it, so every flow is quick to try;
- with `npm run build` and `npm start`, people see only their own emails, and admins see all of them.

## Features

| Area | What it does |
|---|---|
| Accounts | Join as a graduate or employer, confirm the email, send details (school, degree program, student ID number, batch; or the organization), career services verifies. Lockout after 5 failed sign-ins, password reset, change password. |
| Profiles | Photo, cover, headline, About, experience (with career area), education, skills at Basic/Working/Advanced, certificates and licences, projects, career interests and preferred locations. |
| Community | Posts with text, image or link; five reactions; comments; sharing with a note; reporting. Ranked by recency, connections and engagement. "From career services" shows announcements and upcoming events. |
| People | Connection requests, suggestions (with reasons), graduate directory by batch, degree program, career area, company and location. |
| Messages | One-to-one chat that updates live, unread badges. Allowed between connections, mentor and mentee, employer and applicant, and anyone with career services. |
| Notifications | Reactions, comments, connections, strong job matches, applications, application updates, mentorship and sessions, verification. |
| Jobs | Verified employers post jobs with required skills (level, essential or preferred), credentials (required or preferred) and minimum experience. Search and filter. Save. Apply with a preview of exactly what the employer receives. Employers move applicants through Received → Shortlisted → Interview → Hired / Not selected, with a message. |
| Matching | Every job shows the alumna's match score and why: skills 50, credentials 20, experience 20, preferences 10 (adjustable by career services). Essential skills count double, lower levels earn partial credit, a missing required credential is flagged and ranks the job lower, and missing information is "unknown" with an "up to" score. |
| Skill gap | For any job: what is missing, most important first, how many points closing each gap adds, and a reviewed learning resource. |
| Development plans | Turn a gap into steps with target dates from the weekly study hours. Mark steps doing, done or skipped; add finished skills and credentials to the profile. |
| Mentorship | Experienced alumni open up to mentoring (topics, availability, how many mentees). Graduates find mentors ranked with reasons, send requests, and plan sessions (online or in person) once accepted. |
| Search | One search for people, jobs and posts. |
| Tracer survey | Tracer questions adapted from CHED's Graduate Tracer Survey. Follow-up questions depend on the answers. Sets the graduate's employment status. |
| Events and announcements | Career services posts them for everyone, alumni or employers, with an end date. |
| Career services | Statistics, verification queue, users (suspend, change role), reports queue, hide posts and jobs, catalogue (skills, credentials, learning resources), match weights, tracer results by batch and degree program (groups under 5 hidden, CSV download). |

## Settings

Settings live in `.env.local` (copy `.env.example`). `DATABASE_URL` is required:

| Setting | Purpose |
|---|---|
| `APP_URL` | Address used in links inside emails |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Real email delivery. Leave `SMTP_HOST` empty to keep emails in the local inbox at `/dev/mailbox` |
| `DATABASE_URL`, `PG_SCHEMA` | PostgreSQL connection string and schema (default `public`) |
| `DATA_ENCRYPTION_KEY` | 64 hex characters; retain separately from backups. Local fallback: `data/encryption.key` |
| `UPLOAD_DIR` | Where photos are stored (default `uploads/` next to the database) |

## Security

- Passwords hashed with bcrypt (at least 10 characters, with a letter and a number).
- Sessions are random tokens stored only as hashes, in httpOnly SameSite=Lax cookies; they end on sign-out, suspension and password change.
- 5 failed sign-ins in 15 minutes lock the account for the rest of that window; sign-in never reveals whether an email has an account.
- Every form is validated on the server with zod, and every action checks who is signed in and whether they own the item.
- Uploads are checked by their contents (JPG, PNG or WebP, at most 4 MB), kept outside the public folder and served only to signed-in members.
- Tracer results are shown only in aggregate; groups with fewer than 5 responses are hidden.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run db:migrate` | Apply new files in `db/pg-migrations` |
| `npm run db:reset` | Back up the current schema and uploads, then reset the schema. Aborts if the backup fails |
| `npm run seed` | Load the demo community (safe to run twice: each part runs only while its tables are empty) |
| `npm run create-admin` | Create an administrator account |
| `npm run typecheck`, `npm run lint` | Static checks |
| `npm test` | Unit/integration tests (Vitest, isolated PostgreSQL schemas) |
| `npm run e2e` | Browser tests (Playwright, desktop and phone sizes, against a production build and a fresh database). Includes a check of every main page for sideways scrolling and accessibility problems (axe, WCAG 2.1 AA) |

## Database

PostgreSQL. Active migrations are in `db/pg-migrations/`; each is applied once inside a transaction and recorded in `schema_migrations`. `db/migrations/` contains the historical SQLite schema. Access goes through the Next.js server; the server connection must own the tables or have appropriate server privileges. Migration `002_server_only_access.sql` enables RLS and removes direct browser-role access. Backups contain `snapshot.json`, a manifest, and uploads; retain the encryption key separately. Stop the app while restoring or taking a backup that must include a consistent set of uploaded files.

## Project layout

```
app/              pages (Next.js App Router)
  (app)/          signed-in area: feed, network, alumni, jobs, applications, plans, mentorship,
                  events, tracer, messaging, notifications, search, settings, admin
  (auth)/         sign in, join, verify email, reset password
  api/            live updates (stream), member files, tracer CSV
components/       UI (components/ui holds the shadcn/ui building blocks)
db/pg-migrations/ active PostgreSQL schema
docs/             user guides, schema, feature status
lib/              database, matching, planner, tracer, account rules (lib/auth),
                  form actions (lib/actions), validation, email, live updates
models/           SQL queries, one file per table group
scripts/          migrate, reset, seed, create-admin
tests/unit/       Vitest
tests/e2e/        Playwright
legacy/           the original clone's code, kept for reference only (not built or linted); safe to delete
```

## Tech stack

Next.js 14 and TypeScript · Tailwind CSS and shadcn/ui · PostgreSQL (node-postgres) · zod · bcryptjs · Nodemailer · Server-Sent Events · Vitest, Playwright and axe-core

## Credits

Started from the open-source [LinkedIn clone tutorial by Mshandev](https://github.com/Mshandev/Linkedin-Clone). Skillbridge uses its own name, logo and colours, and is not affiliated with LinkedIn. Matching rules, reference lists, the tracer questions and the starter catalogue come from the Skillbridge 2.0 proposal.
