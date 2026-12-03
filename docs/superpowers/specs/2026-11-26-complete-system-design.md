# Completing Skillbridge: design

Written 2026-11-26. The owner asked to "complete the system and improve it" and has a standing instruction to build
without stopping for approval, so the calls below are mine. Each one is marked with its reason so it can be changed.

## Intent

Build everything `docs/features-status.md` lists as "Not done" that can run locally, bring over the Skillbridge 2.0
proposal modules the Next.js app never had (faculty reports, the blinded evaluation, evidence review), and fix what
the review turned up. Real email delivery (needs the owner's SMTP account) and putting the app online (the owner
decided to stay local) stay out of scope; a backup and restore script prepares for the latter.

Anti-goals: no change to the matching rules or weights, no new external services, no break in the white-and-green
flat look, no deleted user data or files.

## Work, in build order

| # | Part | Summary |
|---|---|---|
| 1 | Staff roles | New `faculty` and `reviewer` roles. Career services creates their accounts and an emailed link sets the password. Each role sees only its own pages. |
| 2 | Graduate outcomes | `/outcomes` (faculty) and `/admin/outcomes` (career services): employment by batch and by program, distributions, most common priority gaps, plan and application activity, evaluation summary. Groups under 5 are hidden. CSV downloads. Tracer results also open to faculty. |
| 3 | Research evaluation | Consent, an understanding check on job explanations, a feedback questionnaire, frozen weights, blinded cases (top 5 from Skillbridge and from a documented baseline, pooled and shuffled), reviewer ratings, results (precision@5, paired difference with 95% CI, paired t-test, Cohen's kappa), proposal targets. |
| 4 | Evidence review | Graduates attach a photo or PDF to a certificate or licence. Career services approves it or returns it with a note. Approved items show "Checked by career services". |
| 5 | Employer invitations | Career services invites an organization by email. The invited employer joins without email confirmation and is verified as soon as they send their details. |
| 6 | Event RSVPs | Going or interested, optional capacity, counts, attendee list and CSV for career services, `.ics` calendar file, notices when an event changes or is cancelled. |
| 7 | Messages | "Seen" read receipts and "typing…" through the existing live stream, with a privacy switch (off hides both, both ways). |
| 8 | Link previews | Title, site and description card for links in posts, fetched on the server with SSRF protection. Text only: no third-party images. |
| 9 | Your data | Download everything about you (JSON). Delete your account with your password. |
| 10 | Dark mode | Light (default), dark, or match the device, in Settings. |
| 11 | Improvements | Security headers, `npm run db:backup` / `db:restore`, role leaks fixed (staff never appear in search, people or messages), docs, user guides, demo data. |

## Decisions

- **Roles need a `users` rebuild.** SQLite cannot change a CHECK constraint, and dropping `users` with foreign keys on
  would cascade-delete everything. The migration runner gains a `-- migrate: foreign-keys-off` marker: it turns
  foreign keys off around that file, runs `PRAGMA foreign_key_check` before committing, and turns them back on. This is
  SQLite's documented 12-step rebuild. The `users` AUTOINCREMENT counter is carried over, so a deleted person's id is
  never reused by someone else (the audit log keeps ids).
- **Faculty and reviewers are not community members.** They have no profile, never appear in search, people,
  suggestions or messages, and cannot post or react. Each server action rejects them, not only the pages. Faculty see
  outcomes, tracer results, events and settings. Reviewers see their cases and settings only, so the blinding holds.
- **Only aggregates leave the outcome pages.** Groups and counts under 5 (the tracer's MIN_GROUP) are masked,
  matching the existing tracer page.
- **Evaluation follows the PHP reference** (`skillbridge-v2/src/Evaluation.php`, `Stats.php`): consenting graduates
  only, at least 3 skills and a 50% profile, cases are snapshots, withdrawing consent removes a case from reviewers
  and results, cases with fewer than 5 accessible jobs are reported apart, and weights must be frozen first. Baseline:
  share of a job's skills held at any level, plus 0.5 when its career area is one of the graduate's interests.
- **Evidence files** live in `uploads/evidence/`, are served only to their owner and career services, and use
  `no-store`. PDFs download instead of opening inline. Matching stays self-reported.
- **Invited employers** are trusted because career services chose them. They skip the queue once their organization
  details are in, and the decision is logged as made by the inviter.
- **Link previews** use `http.request` with a `lookup` hook that refuses private, loopback, link-local and reserved
  addresses at connect time, so DNS rebinding cannot slip through. Limits: 5 s, 3 redirects, 512 KB, HTML only. They
  are fetched in the background after posting and cached for 7 days (a failure is retried after 1 day).
- **Dark mode defaults to light**, because the owner approved the white-and-green look; dark is opt-in.
- **Account deletion** removes uploaded files from disk, then the account (database cascades do the rest). It is
  refused for the last career services account. Audit entries stay, as security records.

## Verification

Unit tests for each part's rules (migration, stats, evaluation, outcomes, evidence, invites, RSVPs, receipts, link
previews, export and delete). The type check stays clean. Browser tests for the main new flows, if this PC's memory
allows a production build.
