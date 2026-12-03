# Skillbridge system audit — 3 December 2026

**Readiness: not approved for production.** Confirmed application defects were patched, and the configured database's direct browser-role exposure was closed. Dependency vulnerabilities and database TLS verification remain release blockers. Automated testing establishes the behaviors listed below; it does not prove that every possible action or failure mode is correct.

## Scope and method

- Inspected the Next.js application, server actions, PostgreSQL models/migrations, account security, uploads, messaging, matching/planning, reporting, backup/restore, configuration, and the November 26 completion specification.
- Inventoried 71 page files and 10 API route handlers. A static literal-href check found no unmatched internal page links; dynamic URLs require runtime coverage.
- Ran TypeScript, ESLint, Vitest with real PostgreSQL schemas, production-build Playwright tests on desktop and phone viewports, axe accessibility checks, and npm dependency auditing.
- Test data uses isolated PostgreSQL schemas. No reset, restore, or demo seed was run against the configured public database. The production-facing database inspection read permissions only, followed by the explicitly described protective migration.
- Preserved the interface, matching weights, business architecture, and existing data. No deployment or external email delivery was performed.

## Findings and corrections

| Severity | Finding | Correction / evidence |
|---|---|---|
| Critical | Supabase `anon` could SELECT 55 public tables without RLS, including users, sessions, email outbox and messages. This bypassed application access checks at the database privilege layer. | Added and applied `002_server_only_access.sql`: RLS enabled, browser-role table/sequence privileges revoked, default grants restricted. Recheck: 55 tables, zero without RLS, zero SELECT grants for `anon` or `authenticated`. Server queries and migration regression tests passed. Actual HTTP exploitation and any historical access were not tested. |
| High | Concurrent wrong sign-in codes lost attempt increments, permitting more than five guesses. The read/delete sequence could also race on successful consumption. | Serialize code checks in a transaction using `FOR UPDATE`. Concurrent-failure and single-consumption regression tests passed; the failure-count test reproduced the defect before the change. |
| High | Changing a password left previously issued sign-in challenges valid. | Cancel pending challenges on password change. Regression reproduced the issue before the patch and passed afterward. |
| Medium | Password validation counted characters, while bcrypt truncates at 72 UTF-8 bytes. | Reject passwords over 72 encoded bytes; tested multibyte boundary values. Existing password verification remains compatible. |
| Medium | Concurrent acceptance of different mentorship requests could exceed a mentor's capacity. | Lock the shared mentor row before counting accepted mentees. Concurrent acceptance test reproduced overbooking and passed after the fix. |
| Medium | Resubmitting an active application reset an employer's decision and application snapshot. | Conflict updates now apply only to withdrawn applications; duplicate actions return a clear message without sending another alert. Tested preserved interview status/snapshot and withdrawal/reapplication. |
| Medium | Link previews used a socket inactivity timeout, so a continuously trickling response could hold a connection beyond the documented five-second limit. | Added an absolute request deadline. A local HTTP trickle test stops at approximately five seconds; all 10 preview/address-filter tests passed. |
| High | Database backups read separate table snapshots under READ COMMITTED, allowing inconsistent cross-table data during writes. | Backup reads now use REPEATABLE READ. Ordinary restore round trips pass; simultaneous database writes during backup were not stress-tested. |
| High | Restore moved live uploads away before knowing whether database rows could be restored. Recovery copies lacked the manifest required by the restore CLI. | Create a complete recovery backup; keep live uploads until database restoration commits. Invalid foreign-key restore test confirms database rollback and preservation of live files. Recovery copies include manifests. |
| Medium | Backups created within one second could overwrite the same folder. | Unique UUID suffixes; successive-backup regression passed. |
| High | `db:reset` swallowed backup failures and proceeded to drop the schema. | Backup failure now aborts the script. Reviewed and typechecked; the destructive reset command was intentionally not executed against existing data. |
| High/Critical | Initial dependency audit reported 22 vulnerable packages: 10 moderate, 10 high, 2 critical. | Installed compatible updates using the lockfile. Remaining findings are documented below; no forced framework migration was attempted. |
| Medium | Setup/schema documentation described SQLite and listed several implemented features as missing. | Corrected PostgreSQL prerequisites, active migration paths, feature inventory and backup guidance. Historical design documents remain historical references. |

## Verification results

Final suite results are recorded after the regression run completes.

Focused checks completed during the audit:

- 43 tests across authentication security, validation, mentorship and backup/restore passed after their fixes.
- 7 database tests passed, covering migrations, repeat execution, concurrency, rollback, foreign keys/cascades, role constraints, audit immutability, RLS and browser-role grants.
- 9 job tests passed after the application fix, including applying, employer status changes, withdrawal and reapplication.
- TypeScript and ESLint passed before modifications and after the first fix set; final checks follow the last code/dependency changes.

The first browser run encountered two initial desktop timeouts. These are failures, not passes, and require the final rerun to establish whether they persist. Earlier broad Vitest attempts stalled and were interrupted; their partial results are not counted as complete suites.

## Remaining blockers and limitations

1. **Critical — dependencies:** the compatible update audit still reports 7 vulnerable packages (1 moderate, 5 high, 1 critical), including Next.js. npm proposes a breaking framework upgrade. A forced major upgrade would change the supported API surface and needs a deliberate migration with full regression testing. Do not deploy this dependency set as security-cleared.
2. **High — database TLS:** `lib/db.ts` uses `rejectUnauthorized: false` for remote connections. A separate strict-verification probe failed with `SELF_SIGNED_CERT_IN_CHAIN`. Supply and validate the database provider's trusted CA chain, then enable certificate verification and rerun connectivity/tests. Disabling verification was not treated as a successful fix; blindly enabling it would currently break the application.
3. **Production services unverified:** real SMTP delivery/retries, HTTPS/reverse-proxy cookie behavior, hosting persistence, recovery after host failure, production monitoring, and secret rotation were not validated. No real email was sent.
4. **Performance:** matching notifications load each graduate's candidate data and write notifications synchronously; candidate ranking and mentor suggestions also issue per-person queries. These are scaling risks, not measured capacity failures. No representative concurrency/load benchmark or query-plan analysis was completed. The in-memory live-update bus still requires a single server process.
5. **File recovery:** database snapshots are consistent, but uploads and database rows do not form a distributed atomic snapshot. Stop writers for a fully consistent file backup/restore. Filesystem failure after the database restore commits remains an operational recovery scenario; the previous complete backup is retained.
6. **Catalogue completeness:** starter learning resources are demonstration entries marked reviewed. Career services must confirm course availability, prices and applicability before real use; this audit did not invent replacements.
7. **Coverage bounds:** browser automation covers the defined workflows and viewports, not every browser/device, keyboard/screen-reader interaction, malicious payload, race, disaster scenario or arbitrary data volume. No claim of exhaustive penetration testing, accessibility certification or error-free operation is made.

## Release recommendations

Keep the database browser-role restrictions in place. Resolve the framework/dependency advisories and trusted database TLS first. Then validate SMTP, HTTPS, persistent uploads and encryption-key recovery in a staging deployment, perform a restore drill, and measure realistic matching/chat load. Review access history and decide whether credential/session rotation is needed in light of the former database exposure; this audit cannot establish whether anyone accessed it.

Reference: PostgreSQL's [transaction isolation documentation](https://www.postgresql.org/docs/18/transaction-iso.html) explains why READ COMMITTED uses separate statement snapshots. The [node-postgres TLS documentation](https://node-postgres.com/features/ssl) describes verified certificate configuration.
