import { beforeAll, describe, expect, it } from "vitest";
import { LOCKOUT_ATTEMPTS } from "@/lib/auth/policy";
import { changePassword, createAccount } from "@/lib/auth/service";
import { checkSignInCode, countTrustedDevices, findSignInChallenge, startSignInChallenge, trustDevice } from "@/lib/auth/two-factor";
import { seedCatalogue } from "@/lib/catalogue";
import { csvCell } from "@/lib/csv";
import { resolveSslOption, run, scalar } from "@/lib/db";
import { parsePage, parsePositiveInt } from "@/lib/forms";
import { buildSnapshot } from "@/lib/jobs";
import { checkPreviewUrl, isPublicAddress } from "@/lib/link-preview";
import { listOutbox } from "@/lib/mail";
import { scoreMatch } from "@/lib/matching";
import { deleteAccount } from "@/lib/my-data";
import { notifyUser } from "@/lib/notify";
import { employmentReport, secondarySuppressedIndexes, suppressDistribution } from "@/lib/outcomes";
import { manilaToday } from "@/lib/personal";
import { manilaInputToIso } from "@/lib/time";
import { summaryCsv, type TracerAnswers } from "@/lib/tracer";
import { workDetailsSchema } from "@/lib/validation/auth";
import { announcementSchema } from "@/lib/validation/campus";
import { jobSchema } from "@/lib/validation/jobs";
import { mentorSettingsSchema } from "@/lib/validation/mentorship";
import { certificationSchema, preferencesSchema } from "@/lib/validation/profile";
import { deleteMessage, setSuspended } from "@/models/admin.model";
import { saveCertification } from "@/models/certification.model";
import { countConnections, countIncomingRequests, sendRequest } from "@/models/connection.model";
import { listEducation, saveEducation } from "@/models/education.model";
import { saveExperience } from "@/models/experience.model";
import { recentApplicants } from "@/models/hiring.model";
import { createJob, loadCandidate, loadCandidates, saveApplication } from "@/models/job.model";
import { listMentorCandidates, saveMentorSettings } from "@/models/mentorship.model";
import { createConversation, sendMessage } from "@/models/message.model";
import { listNotifications } from "@/models/notification.model";
import { saveResource } from "@/models/plan.model";
import { saveCareerPreferences } from "@/models/profile.model";
import { insertSession, pruneExpiredAuthRecords } from "@/models/session.model";
import { listCatalogueSkills, setUserSkill } from "@/models/skill.model";
import { findUserById } from "@/models/user.model";
import { GOOD_PASSWORD, makeAlumni, uniqueEmail } from "./helpers";

const makeEmployer = () => createAccount({
    role: "employer", firstName: "Test", lastName: "Employer", email: uniqueEmail("emp"),
    password: GOOD_PASSWORD, status: "active", emailVerified: true,
});

beforeAll(async () => { await seedCatalogue(); });

describe("audit regression checks", () => {
    it("omits conditional tracer questions asked to fewer than MIN_GROUP respondents from CSV export", () => {
        const employed: TracerAnswers = {
            sex: "Female",
            employed: "Yes",
            related: "Yes",
        };
        const unemployed: TracerAnswers = {
            sex: "Male",
            employed: "No",
            unemployed_reason: "Health-related",
        };
        const csv = summaryCsv([{
            gradYear: 2025,
            program: "BS Nursing",
            responses: [employed, employed, employed, employed, employed, unemployed],
        }]);

        // Group size is 6 (>= 5), so overall questions and employed-only questions (asked=5) appear
        expect(csv).toContain("Are you presently employed?");
        expect(csv).toContain("Is your present job related to your degree?");
        // Only 1 respondent answered unemployed_reason (< 5), so it must be suppressed
        expect(csv).not.toContain("Main reason you are not employed");
        expect(csv).not.toContain("Health-related");
    });

    it("handles invalid targets, duplicate titles, and missing ids in saveResource without throwing", async () => {
        const skill = (await listCatalogueSkills())[0];
        const base = {
            provider: "TESDA", format: "Online", cost: "Free", url: "https://example.org/course", hours: 8, reviewed: true,
        };

        expect(await saveResource({ ...base, kind: "skill", skillId: 999_999, credentialId: null, title: "Bad skill target" }))
            .toEqual({ ok: false, reason: "invalid_target" });
        expect(await saveResource({ ...base, kind: "credential", skillId: null, credentialId: 999_999, title: "Bad credential target" }))
            .toEqual({ ok: false, reason: "invalid_target" });

        const uniqueTitle = `Audit Unique Course ${Date.now()}`;
        const created = await saveResource({ ...base, kind: "skill", skillId: skill.id, credentialId: null, title: uniqueTitle });
        expect(created).toMatchObject({ ok: true });

        expect(await saveResource({ ...base, kind: "skill", skillId: skill.id, credentialId: null, title: uniqueTitle }))
            .toEqual({ ok: false, reason: "duplicate" });
        expect(await saveResource({ ...base, kind: "experience", skillId: null, credentialId: null, title: `${uniqueTitle} edit` }, 999_999))
            .toEqual({ ok: false, reason: "not_found" });
    });

    it("enforces password lockout on changePassword after repeated wrong attempts", async () => {
        const id = await makeAlumni();
        for (let i = 0; i < LOCKOUT_ATTEMPTS; i++) {
            expect(await changePassword(id, `WrongPass${i}!!`, "NewBridge2027")).toEqual({ ok: false, reason: "wrong_password" });
        }
        const locked = await changePassword(id, GOOD_PASSWORD, "NewBridge2027");
        expect(locked.ok).toBe(false);
        if (!locked.ok) expect(locked.reason).toBe("locked");
    });

    it("enforces password lockout on deleteAccount after repeated wrong attempts", async () => {
        const id = await makeAlumni();
        const user = (await findUserById(id))!;
        for (let i = 0; i < LOCKOUT_ATTEMPTS; i++) {
            expect(await deleteAccount(user, `WrongPass${i}!!`, null)).toBe("wrong_password");
        }
        expect(await deleteAccount(user, GOOD_PASSWORD, null)).toBe("locked");
        expect(await findUserById(id)).toBeDefined();
    });

    it("rejects impossible calendar dates in jobSchema and announcementSchema", async () => {
        const skill = (await listCatalogueSkills())[0];
        const validJob = {
            title: "Staff Nurse",
            orgName: "Bulacan Hospital",
            description: "Provide bedside care and patient monitoring across hospital wards.",
            careerArea: "Healthcare & Nursing",
            region: "Bulacan",
            location: "Malolos",
            workMode: "onsite",
            jobType: "full_time",
            minYears: 0,
            salary: "",
            closesOn: "2099-02-31",
            skills: [{ skillId: skill.id, level: 2, essential: true }],
            credentials: [],
        };
        expect(jobSchema.safeParse(validJob).success).toBe(false);
        expect(jobSchema.safeParse({ ...validJob, closesOn: manilaToday() }).success).toBe(true);

        const validAnnouncement = {
            title: "Campus Job Fair",
            body: "Join career services at the main auditorium this Friday.",
            audience: "all",
            linkUrl: "",
            showUntil: "2099-04-31",
        };
        expect(announcementSchema.safeParse(validAnnouncement).success).toBe(false);
        expect(announcementSchema.safeParse({ ...validAnnouncement, showUntil: manilaToday() }).success).toBe(true);
    });

    it("sorts 'Year not given' after numeric graduation years in employmentReport", () => {
        const report = employmentReport([
            { id: 1, program: "BS Nursing", gradYear: null, employmentStatus: "Seeking employment" },
            { id: 2, program: "BS Nursing", gradYear: 2024, employmentStatus: "Employed, relevant field" },
            { id: 3, program: "BS Nursing", gradYear: 2025, employmentStatus: "Employed, relevant field" },
        ]);
        expect(report.byBatch.map((b) => b.label)).toEqual(["2025", "2024", "Year not given"]);
    });

    it("rejects floats, overflows, and invalid strings in parsePositiveInt and parsePage", () => {
        expect(parsePositiveInt("42")).toBe(42);
        expect(parsePositiveInt("1.5")).toBeNull();
        expect(parsePositiveInt("99999999999")).toBeNull();
        expect(parsePositiveInt("0")).toBeNull();
        expect(parsePositiveInt("-5")).toBeNull();
        expect(parsePositiveInt("Infinity")).toBeNull();
        expect(parsePage("1.5")).toBe(1);
        expect(parsePage("Infinity")).toBe(1);
        expect(parsePage("250000")).toBe(100_000);
    });

    it("updates state-changing unread notifications instead of dropping them, and keeps distinct session updates", async () => {
        const alumni = await makeAlumni();
        const employer = await makeEmployer();
        await notifyUser(alumni, { type: "application_status", actorId: employer, entityType: "job", entityId: 99, data: { title: "Nurse", status: "shortlisted" } });
        await notifyUser(alumni, { type: "application_status", actorId: employer, entityType: "job", entityId: 99, data: { title: "Nurse", status: "hired" } });
        const statusNotifs = (await listNotifications(alumni)).filter((n) => n.type === "application_status");
        expect(statusNotifs).toHaveLength(1);
        expect(statusNotifs[0].data).toMatchObject({ status: "hired" });

        await notifyUser(alumni, { type: "session_proposed", actorId: employer, entityType: "mentorship", entityId: 12 });
        await notifyUser(alumni, { type: "session_proposed", actorId: employer, entityType: "mentorship", entityId: 12 });
        expect((await listNotifications(alumni)).filter((n) => n.type === "session_proposed")).toHaveLength(2);
    });

    it("carries over unexpired 2FA attempt counts when a new challenge is started", async () => {
        const user = (await findUserById(await makeAlumni()))!;
        const token1 = await startSignInChallenge(user, "/feed");
        const code1 = (await listOutbox(user.email))[0].bodyText.match(/sign-in code: (\d{6})/)![1];
        const wrong = code1 === "000000" ? "111111" : "000000";
        expect(await checkSignInCode(token1, wrong)).toMatchObject({ ok: false, reason: "wrong", attemptsLeft: 4 });
        expect(await checkSignInCode(token1, wrong)).toMatchObject({ ok: false, reason: "wrong", attemptsLeft: 3 });

        const token2 = await startSignInChallenge(user, "/feed");
        expect(await findSignInChallenge(token2)).toMatchObject({ attemptsLeft: 3 });
    });

    it("blocks special IPv6 SSRF ranges, trailing-dot localhost, leading-space CSV formulas, and invalid calendar datetimes", () => {
        expect(isPublicAddress("::7f00:1")).toBe(false);
        expect(isPublicAddress("fec0::1")).toBe(false);
        expect(isPublicAddress("2002:7f00:1::")).toBe(false);
        expect(isPublicAddress("64:ff9b:1::1")).toBe(false);
        expect(checkPreviewUrl("http://localhost./secret")).toBeNull();

        expect(csvCell(" =CMD()")).toBe("' =CMD()");
        expect(csvCell("|calc")).toBe("'|calc");

        expect(manilaInputToIso("2026-02-31T09:00")).toBeNull();
        expect(manilaInputToIso("2026-04-31T10:00")).toBeNull();
        expect(manilaInputToIso("2026-05-01T25:00")).toBeNull();
        expect(manilaInputToIso("2026-05-01T09:30")).toBe("2026-05-01T01:30:00.000Z");
    });

    it("deduplicates repeated multi-choice form values and rejects punctuation-only credentials", async () => {
        const user = await makeAlumni();
        const prefs = preferencesSchema.parse({
            careerAreas: ["Computing & IT", "Computing & IT"],
            regions: ["Bulacan", "Bulacan"],
        });
        expect(prefs.careerAreas).toEqual(["Computing & IT"]);
        expect(prefs.regions).toEqual(["Bulacan"]);
        await saveCareerPreferences(user, ["Computing & IT", "Computing & IT"], ["Bulacan", "Bulacan"]);

        const mentor = mentorSettingsSchema.parse({
            accepting: true, maxMentees: 2, availability: "Weekends", about: "",
            topics: ["Job hunting and interviews", "Job hunting and interviews"],
        });
        expect(mentor.topics).toEqual(["Job hunting and interviews"]);
        await saveMentorSettings(user, { accepting: true, maxMentees: 2, availability: "Weekends", about: "", topics: ["Job hunting and interviews", "Job hunting and interviews"] });

        const work = workDetailsSchema.safeParse({
            employmentStatus: "Seeking employment", jobTitle: "", employerName: "", careerGoal: "Engineer",
            careerAreas: ["Computing & IT", "Computing & IT"],
            regions: ["Bulacan", "Bulacan"],
        });
        expect(work.success).toBe(true);
        if (work.success) expect(work.data.careerAreas).toEqual(["Computing & IT"]);

        expect(certificationSchema.safeParse({ name: "---" }).success).toBe(false);
        const skill = (await listCatalogueSkills())[0];
        expect(jobSchema.safeParse({
            title: "Staff Nurse", orgName: "Hospital", description: "Provide bedside care and patient monitoring across hospital wards.",
            careerArea: "Healthcare & Nursing", region: "Bulacan", location: "", workMode: "onsite", jobType: "full_time", minYears: 0, salary: "", closesOn: "",
            skills: [{ skillId: skill.id, level: 2, essential: true }],
            credentials: [{ name: "...", mandatory: true }],
        }).success).toBe(false);
    });

    it("serializes concurrent connection requests and direct conversation creation without duplicates", async () => {
        const a = await makeAlumni(), b = await makeAlumni();
        const connResults = await Promise.all([sendRequest(a, b), sendRequest(b, a)]);
        expect(connResults.sort()).toEqual(["accepted", "sent"]);

        const convIds = await Promise.all([createConversation(a, b), createConversation(b, a)]);
        expect(convIds[0]).toBe(convIds[1]);
    });

    it("handles case-different starter skills in seedCatalogue, NULLS LAST education order, active-only connection counts, and suspension cleanup", async () => {
        await run("UPDATE skills SET name = LOWER(name) WHERE id = (SELECT id FROM skills ORDER BY id LIMIT 1)");
        await expect(seedCatalogue()).resolves.toBeUndefined();

        const user = await makeAlumni();
        await saveEducation(user, { school: "School A", degree: "BS", field: "IT", startYear: null, endYear: 2022, description: "" });
        await saveEducation(user, { school: "School B", degree: "BS", field: "IT", startYear: 2018, endYear: 2022, description: "" });
        const edu = await listEducation(user);
        expect(edu[0].school).toBe("School B");
        expect(edu[1].school).toBe("School A");

        const friend = await makeAlumni();
        const requester = await makeAlumni();
        await sendRequest(user, friend);
        await sendRequest(friend, user);
        await sendRequest(requester, user);
        expect(await countConnections(user)).toBe(1);
        expect(await countIncomingRequests(user)).toBe(1);

        const friendUser = (await findUserById(friend))!;
        await trustDevice(friend);
        const challenge = await startSignInChallenge(friendUser, "/feed");
        await setSuspended(friend, true);
        await setSuspended(requester, true);
        expect(await countConnections(user)).toBe(0);
        expect(await countIncomingRequests(user)).toBe(0);
        expect(await countTrustedDevices(friend)).toBe(0);
        expect(await findSignInChallenge(challenge)).toBeUndefined();

        // deleteMessage recalculates conversations.last_message_at
        const c = await makeAlumni();
        const convId = await createConversation(user, c);
        const m1 = await sendMessage(convId, user, "First");
        const m2 = await sendMessage(convId, c, "Second");
        expect(await deleteMessage(m2)).toBe(true);
        const expectedAt = await scalar<string>("SELECT created_at FROM messages WHERE id = $1", [m1]);
        expect(await scalar<string>("SELECT last_message_at FROM conversations WHERE id = $1", [convId])).toBe(expectedAt);
    });

    it("rescales scoreMatch when job.skills is empty and flags missingRequired in recentApplicants", async () => {
        const res = scoreMatch(
            { skills: new Map(), credentials: new Set(), credentialsKnown: true, experienceKnown: true, yearsByArea: new Map([["Information Technology", 5]]), interests: ["Information Technology"], regions: ["Bulacan"] },
            { careerArea: "Information Technology", region: "Bulacan", minYears: 2, skills: [], credentials: [] },
        );
        expect(res.score).toBe(100);

        const employer = await makeEmployer();
        const applicant = await makeAlumni();
        const skill = (await listCatalogueSkills())[0];
        const jobId = await createJob(employer, {
            orgName: "Clinic", title: "Registered Nurse", description: "Provide clinical nursing care in hospital wards.",
            careerArea: "Healthcare & Nursing", region: "Bulacan", location: "", workMode: "onsite", jobType: "full_time", minYears: 0, salary: "", closesOn: null,
            skills: [{ skillId: skill.id, level: 2, essential: true }],
            credentials: [{ name: "PRC Registered Nurse", mandatory: true }],
        });
        const match = scoreMatch(
            { skills: new Map([[skill.id, 2]]), credentials: new Set(), credentialsKnown: true, experienceKnown: true, yearsByArea: new Map(), interests: ["Healthcare & Nursing"], regions: ["Bulacan"] },
            { careerArea: "Healthcare & Nursing", region: "Bulacan", minYears: 0, skills: [{ skillId: skill.id, name: skill.name, level: 2, essential: true }], credentials: [{ credentialId: 1, name: "PRC Registered Nurse", mandatory: true }] },
        );
        const applicantUser = (await findUserById(applicant))!;
        await saveApplication(jobId, applicant, "Applying now", await buildSnapshot(applicantUser, match));
        const recent = await recentApplicants(employer);
        expect(recent[0].missingRequired).toBe(true);
    });

    it("resolves PostgreSQL TLS options strictly when CA or strict verification is configured", () => {
        const saved = {
            PG_SSL: process.env.PG_SSL,
            PG_CA_CERT: process.env.PG_CA_CERT,
            PG_CA_CERT_FILE: process.env.PG_CA_CERT_FILE,
            PG_SSL_REJECT_UNAUTHORIZED: process.env.PG_SSL_REJECT_UNAUTHORIZED,
        };
        try {
            delete process.env.PG_SSL;
            delete process.env.PG_CA_CERT;
            delete process.env.PG_CA_CERT_FILE;
            delete process.env.PG_SSL_REJECT_UNAUTHORIZED;

            expect(resolveSslOption("postgresql://postgres:pw@localhost:5432/db")).toBe(false);
            expect(resolveSslOption("postgresql://postgres:pw@db.example.com:5432/db")).toEqual({ rejectUnauthorized: false });

            process.env.PG_SSL_REJECT_UNAUTHORIZED = "true";
            expect(resolveSslOption("postgresql://postgres:pw@db.example.com:5432/db")).toEqual({ rejectUnauthorized: true });

            delete process.env.PG_SSL_REJECT_UNAUTHORIZED;
            process.env.PG_CA_CERT = "-----BEGIN CERTIFICATE-----\\nTEST\\n-----END CERTIFICATE-----";
            expect(resolveSslOption("postgresql://postgres:pw@db.example.com:5432/db")).toEqual({
                rejectUnauthorized: true,
                ca: "-----BEGIN CERTIFICATE-----\nTEST\n-----END CERTIFICATE-----",
            });

            process.env.PG_SSL = "false";
            expect(resolveSslOption("postgresql://postgres:pw@db.example.com:5432/db")).toBe(false);
        } finally {
            for (const [k, v] of Object.entries(saved)) {
                if (v === undefined) delete process.env[k];
                else process.env[k] = v;
            }
        }
    });

    it("batches candidate profiles and mentor candidates identically to single-user queries", async () => {
        const skills = await listCatalogueSkills();
        const a = await makeAlumni();
        const b = await makeAlumni();
        const viewer = await makeAlumni();

        await setUserSkill(a, skills[0].id, 3);
        await saveCertification(a, { name: "PRC Civil Engineer", issuer: "PRC", issuedMonth: "2023-06", expiresMonth: null, credentialRef: "", url: "" });
        await saveExperience(a, {
            title: "Site Engineer", company: "BuildCo", careerArea: "Engineering & Construction",
            employmentType: "Full-time", location: "Bulacan", startMonth: "2022-01", endMonth: "2024-01", description: "",
        });
        await saveCareerPreferences(a, ["Engineering & Construction"], ["Bulacan"]);
        await run("UPDATE profiles SET no_experience = 1 WHERE user_id = $1", [b]);

        const batched = await loadCandidates([a, b, a]);
        expect(batched.size).toBe(2);
        expect(batched.get(a)).toEqual(await loadCandidate(a));
        expect(batched.get(b)).toEqual(await loadCandidate(b));
        expect((await loadCandidates([])).size).toBe(0);

        await saveMentorSettings(a, {
            accepting: true, maxMentees: 2, availability: "Weekends", about: "Happy to help",
            topics: ["Licensure exams", "Career planning"],
        });
        const mentors = await listMentorCandidates(viewer);
        const mentorA = mentors.find((m) => m.id === a);
        expect(mentorA).toBeDefined();
        expect(mentorA!.topics).toEqual(["Career planning", "Licensure exams"]);
        expect(mentorA!.yearsByArea.get("Engineering & Construction")).toBeGreaterThan(1.5);
        expect(mentors.some((m) => m.id === viewer)).toBe(false);
    });

    it("prunes expired auth records while preserving active sessions, challenges, devices, tokens, and recent attempts", async () => {
        const userId = await makeAlumni();
        const past = new Date(Date.now() - 60_000).toISOString();
        const future = new Date(Date.now() + 3_600_000).toISOString();
        const oldAttempt = new Date(Date.now() - 25 * 60 * 60_000).toISOString();
        const recentAttempt = new Date(Date.now() - 60_000).toISOString();

        await insertSession("expired_sess_audit", userId, past);
        await insertSession("active_sess_audit", userId, future);
        await run("INSERT INTO sign_in_challenges (id, user_id, code_hash, next_path, sent_at, expires_at) VALUES ($1, $2, 'h', '/feed', $3, $4)", ["expired_ch_audit", userId, past, past]);
        await run("INSERT INTO sign_in_challenges (id, user_id, code_hash, next_path, sent_at, expires_at) VALUES ($1, $2, 'h', '/feed', $3, $4)", ["active_ch_audit", userId, recentAttempt, future]);
        await run("INSERT INTO trusted_devices (id, user_id, expires_at) VALUES ($1, $2, $3)", ["expired_dev_audit", userId, past]);
        await run("INSERT INTO trusted_devices (id, user_id, expires_at) VALUES ($1, $2, $3)", ["active_dev_audit", userId, future]);
        await run("INSERT INTO email_tokens (user_id, kind, token_hash, expires_at) VALUES ($1, 'verify_email', $2, $3)", [userId, "expired_tok_audit", past]);
        await run("INSERT INTO email_tokens (user_id, kind, token_hash, expires_at) VALUES ($1, 'verify_email', $2, $3)", [userId, "active_tok_audit", future]);
        await run("INSERT INTO login_attempts (email, ip, success, created_at) VALUES ($1, '127.0.0.1', 0, $2)", ["prune-test@example.edu", oldAttempt]);
        await run("INSERT INTO login_attempts (email, ip, success, created_at) VALUES ($1, '127.0.0.1', 0, $2)", ["prune-test@example.edu", recentAttempt]);

        const pruned = await pruneExpiredAuthRecords();
        expect(pruned.sessions).toBeGreaterThanOrEqual(1);
        expect(pruned.challenges).toBeGreaterThanOrEqual(1);
        expect(pruned.devices).toBeGreaterThanOrEqual(1);
        expect(pruned.tokens).toBeGreaterThanOrEqual(1);
        expect(pruned.attempts).toBeGreaterThanOrEqual(1);

        expect(await scalar<number>("SELECT COUNT(*) FROM sessions WHERE id = 'expired_sess_audit'")).toBe(0);
        expect(await scalar<number>("SELECT COUNT(*) FROM sessions WHERE id = 'active_sess_audit'")).toBe(1);
        expect(await scalar<number>("SELECT COUNT(*) FROM sign_in_challenges WHERE id = 'expired_ch_audit'")).toBe(0);
        expect(await scalar<number>("SELECT COUNT(*) FROM sign_in_challenges WHERE id = 'active_ch_audit'")).toBe(1);
        expect(await scalar<number>("SELECT COUNT(*) FROM trusted_devices WHERE id = 'expired_dev_audit'")).toBe(0);
        expect(await scalar<number>("SELECT COUNT(*) FROM trusted_devices WHERE id = 'active_dev_audit'")).toBe(1);
        expect(await scalar<number>("SELECT COUNT(*) FROM email_tokens WHERE token_hash = 'expired_tok_audit'")).toBe(0);
        expect(await scalar<number>("SELECT COUNT(*) FROM email_tokens WHERE token_hash = 'active_tok_audit'")).toBe(1);
        expect(await scalar<number>("SELECT COUNT(*) FROM login_attempts WHERE email = 'prune-test@example.edu'")).toBe(1);
    });

    it("applies complementary secondary suppression only when exactly one small group is hidden", () => {
        // Exactly one small group -> hides the smallest visible positive group too
        const oneSmall = suppressDistribution([
            { label: "BS Nursing", count: 10 },
            { label: "BS IT", count: 7 },
            { label: "BS Psychology", count: null },
        ]);
        expect(oneSmall).toEqual([
            { label: "BS Nursing", count: 10 },
            { label: "BS IT", count: null, suppressedLabel: "hidden for privacy" },
            { label: "BS Psychology", count: null },
        ]);

        // Two small groups already protect each other -> no extra suppression
        const twoSmall = suppressDistribution([
            { label: "BS Nursing", count: 10 },
            { label: "BS IT", count: null },
            { label: "BS Psychology", count: null },
        ]);
        expect(twoSmall[0]).toEqual({ label: "BS Nursing", count: 10 });

        // Zero small groups -> no suppression (0 count is not a small positive group)
        expect(secondarySuppressedIndexes([10, 7, 0], (n) => n > 0 && n < 5, (n) => n).size).toBe(0);

        // Single-row distribution -> does not crash
        expect(secondarySuppressedIndexes([2], (n) => n > 0 && n < 5, (n) => n).size).toBe(0);
    });
});
