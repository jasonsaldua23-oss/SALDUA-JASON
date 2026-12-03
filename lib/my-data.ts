// "Your data" (Data Privacy Act of 2012: the right to access and the right to erasure).
import { all, one, pluck, run, tx } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { verifyPassword } from "@/lib/auth/password";
import { lockedUntil, recordLoginAttempt } from "@/models/loginAttempt.model";
import { removeEvidenceFile } from "@/lib/evidence";
import { removeUploadFile } from "@/lib/files";
import type { ImageMime } from "@/models/file.model";
import { listEvidenceFiles } from "@/models/evidence.model";
import { getFullProfile, getGraduateDetails } from "@/models/profile.model";
import { findUserRowById, type IUser } from "@/models/user.model";

const parsed = (rows: Record<string, unknown>[], ...columns: string[]) =>
    rows.map((row) => ({ ...row, ...Object.fromEntries(columns.map((c) => [c, typeof row[c] === "string" ? JSON.parse(row[c] as string) : row[c]])) }));

export const collectMyData = async (user: IUser) => {
    const id = user.id;
    const [
        graduate, profile, certificateProofs, posts, comments, reactions, connections, conversations,
        notifications, savedJobs, jobSearches, applications, invitationsToApply, jobsPosted, rawPlans,
        mentorSettings, mentorTopics, rawMentorships, tracerRows, events,
        takingPart, understandingChecks, questionnaire, reportsYouSent, sessions, trustedDevices, securityLog,
    ] = await Promise.all([
        user.role === "alumni" ? getGraduateDetails(id) : Promise.resolve(undefined),
        getFullProfile({ id, role: user.role }),
        all(`SELECT certification_id AS "certificationId", mime, size, status, review_note AS "reviewNote", reviewed_at AS "reviewedAt", created_at AS "sentAt"
             FROM certification_evidence WHERE user_id = $1`, [id]),
        all('SELECT id, body, link_url AS "linkUrl", repost_of AS "sharedPostId", hidden_at AS "hiddenAt", created_at AS "createdAt" FROM posts WHERE author_id = $1 ORDER BY id', [id]),
        all('SELECT id, post_id AS "postId", body, hidden_at AS "hiddenAt", created_at AS "createdAt" FROM comments WHERE author_id = $1 ORDER BY id', [id]),
        all('SELECT post_id AS "postId", type, created_at AS "createdAt" FROM reactions WHERE user_id = $1', [id]),
        all(`SELECT c.status, c.created_at AS "requestedAt", c.responded_at AS "respondedAt",
                    CASE WHEN c.requester_id = $1 THEN 1 ELSE 0 END AS "youAsked",
                    u.first_name || ' ' || u.last_name AS person
             FROM connections c JOIN users u ON u.id = CASE WHEN c.requester_id = $1 THEN c.addressee_id ELSE c.requester_id END
             WHERE c.requester_id = $1 OR c.addressee_id = $1`, [id]),
        all(`SELECT m.conversation_id AS "conversationId", u.first_name || ' ' || u.last_name AS sender,
                    CASE WHEN m.sender_id = $1 THEN 1 ELSE 0 END AS "fromYou", m.body, m.created_at AS "sentAt"
             FROM messages m JOIN users u ON u.id = m.sender_id
             WHERE m.conversation_id IN (SELECT conversation_id FROM conversation_members WHERE user_id = $1)
             ORDER BY m.conversation_id, m.id`, [id]),
        all('SELECT type, entity_type AS about, entity_id AS "aboutId", data, read_at AS "readAt", created_at AS "createdAt" FROM notifications WHERE user_id = $1 ORDER BY id', [id]),
        all('SELECT job_id AS "jobId", created_at AS "savedAt" FROM saved_jobs WHERE user_id = $1', [id]),
        all(`SELECT js.query, js.career_area AS "careerArea", js.region, js.job_type AS "jobType",
                    js.work_mode AS "workMode", s.name AS skill, js.created_at AS "searchedAt"
             FROM job_searches js LEFT JOIN skills s ON s.id = js.skill_id
             WHERE js.user_id = $1 ORDER BY js.created_at DESC, js.id DESC`, [id]),
        all(`SELECT a.job_id AS "jobId", j.title AS "jobTitle", j.org_name AS organization, a.note, a.snapshot AS "sharedWithEmployer", a.match_score AS "matchScore",
                    a.status, a.status_message AS "employerMessage", a.withdrawn_at AS "withdrawnAt", a.created_at AS "sentAt"
             FROM applications a JOIN jobs j ON j.id = a.job_id WHERE a.applicant_id = $1`, [id]),
        all('SELECT job_id AS "jobId", created_at AS "invitedAt" FROM job_invites WHERE alumni_id = $1', [id]),
        all('SELECT id, title, org_name AS organization, status, closes_on AS "closesOn", created_at AS "postedAt" FROM jobs WHERE poster_id = $1', [id]),
        all('SELECT id, title, weekly_hours AS "weeklyHours", started_on AS "startedOn" FROM plans WHERE user_id = $1', [id]),
        one("SELECT * FROM mentor_settings WHERE user_id = $1", [id]),
        pluck<string>("SELECT topic FROM mentor_topics WHERE user_id = $1", [id]),
        all(`SELECT m.id, m.topic, m.message, m.status, m.response_message AS response,
                    CASE WHEN m.mentor_id = $1 THEN 1 ELSE 0 END AS "youAreMentor",
                    u.first_name || ' ' || u.last_name AS "otherPerson", m.created_at AS "createdAt"
             FROM mentorships m JOIN users u ON u.id = CASE WHEN m.mentor_id = $1 THEN m.mentee_id ELSE m.mentor_id END
             WHERE m.mentor_id = $1 OR m.mentee_id = $1`, [id]),
        all('SELECT answers, employment_status AS "employmentStatus", submitted_at AS "submittedAt", updated_at AS "updatedAt" FROM tracer_responses WHERE user_id = $1', [id]),
        all('SELECT r.status, e.title, e.starts_at AS "startsAt", r.updated_at AS "answeredAt" FROM event_rsvps r JOIN events e ON e.id = r.event_id WHERE r.user_id = $1', [id]),
        one('SELECT research_consent AS consent, research_consent_at AS "changedAt" FROM profiles WHERE user_id = $1', [id]),
        all('SELECT job_id AS "jobId", item_label AS requirement, answer, actual, correct, created_at AS "answeredAt" FROM understanding_checks WHERE user_id = $1', [id]),
        one('SELECT q1, q2, q3, q4, q5, q6, comment, created_at AS "sentAt" FROM evaluation_feedback WHERE user_id = $1', [id]),
        all('SELECT target_type AS about, target_id AS "aboutId", reason, details, status, created_at AS "sentAt" FROM reports WHERE reporter_id = $1', [id]),
        all('SELECT created_at AS "startedAt", expires_at AS "expiresAt", user_agent AS browser, ip FROM sessions WHERE user_id = $1', [id]),
        all('SELECT created_at AS "trustedAt", expires_at AS until, user_agent AS browser FROM trusted_devices WHERE user_id = $1', [id]),
        all("SELECT action, details, ip, created_at AS at FROM audit_log WHERE actor_id = $1 ORDER BY id", [id]),
    ]);

    const planIds = rawPlans.map((p) => Number(p.id));
    const mentorshipIds = rawMentorships.map((m) => Number(m.id));
    const [allPlanItems, allSessions] = await Promise.all([
        planIds.length
            ? all<Record<string, unknown> & { planId: number }>('SELECT plan_id AS "planId", label, kind, tag, status, weeks, hours, done_at AS "doneAt" FROM plan_items WHERE plan_id = ANY($1::int[]) ORDER BY plan_id, position', [planIds])
            : Promise.resolve([]),
        mentorshipIds.length
            ? all<Record<string, unknown> & { mentorshipId: number }>('SELECT mentorship_id AS "mentorshipId", scheduled_at AS "startsAt", duration_minutes AS minutes, mode, location, agenda, status FROM mentorship_sessions WHERE mentorship_id = ANY($1::int[]) ORDER BY mentorship_id, id', [mentorshipIds])
            : Promise.resolve([]),
    ]);
    const developmentPlans = rawPlans.map((plan) => ({
        ...plan,
        steps: allPlanItems.filter((item) => item.planId === Number(plan.id)).map(({ planId: _pid, ...step }) => step),
    }));
    const mentorships = rawMentorships.map((m) => ({
        ...m,
        sessions: allSessions.filter((s) => s.mentorshipId === Number(m.id)).map(({ mentorshipId: _mid, ...session }) => session),
    }));

    return {
        about: "Everything Skillbridge keeps about you, as of the date below. Passwords and security tokens are stored only as one-way hashes and are not included.",
        exportedAt: new Date().toISOString(),
        account: {
            email: user.email, role: user.role, firstName: user.firstName, lastName: user.lastName, profileAddress: `/u/${user.slug}`, status: user.status,
            joinedAt: user.createdAt, emailConfirmedAt: user.emailVerifiedAt, verifiedAt: user.verifiedAt, lastSeenAt: user.lastSeenAt,
            readReceipts: user.readReceipts, twoFactorEnabled: user.twoFactorEnabled,
        },
        personalDetails: graduate ?? null,
        profile,
        certificateProofs,
        posts,
        comments,
        reactions,
        connections,
        conversations,
        notifications: parsed(notifications, "data"),
        savedJobs,
        jobSearches,
        applications: parsed(applications, "sharedWithEmployer"),
        invitationsToApply,
        jobsPosted,
        developmentPlans,
        mentoring: {
            settings: mentorSettings ?? null,
            topics: mentorTopics,
            mentorships,
        },
        tracerSurvey: parsed(tracerRows, "answers")[0] ?? null,
        events,
        evaluation: {
            takingPart: takingPart ?? null,
            understandingChecks,
            questionnaire: questionnaire ?? null,
        },
        reportsYouSent,
        signIns: {
            sessions,
            trustedDevices,
            securityLog,
        },
    };
}

export type DeleteResult = "deleted" | "wrong_password" | "locked" | "last_admin";

export const deleteAccount = async (user: IUser, password: string, ip: string | null): Promise<DeleteResult> => {
    const row = await findUserRowById(user.id);
    if (!row) return "deleted";
    if (await lockedUntil(row.email)) return "locked";
    if (!(await verifyPassword(password, row.password_hash))) {
        await recordLoginAttempt(row.email, ip, false);
        return "wrong_password";
    }
    const outcome = await tx(async () => {
        if (user.role === "admin") {
            const admins = await all<{ id: number }>("SELECT id FROM users WHERE role = 'admin' AND status = 'active' FOR UPDATE");
            if (admins.length <= 1) return { status: "last_admin" as const, files: [] as { id: string, mime: ImageMime }[], evidenceIds: [] as string[] };
        }
        const files = await all<{ id: string, mime: ImageMime }>("SELECT id, mime FROM files WHERE owner_id = $1", [user.id]);
        const evidenceIds = (await listEvidenceFiles(user.id)).map((e) => e.fileId);
        const convIds = await pluck<number>("SELECT conversation_id FROM conversation_members WHERE user_id = $1", [user.id]);
        await recordAudit({ action: "account_deleted", actor: user, target: { type: "user", id: user.id, label: `${user.firstName} ${user.lastName}` }, details: user.role, ip });
        await run("DELETE FROM users WHERE id = $1", [user.id]);
        if (convIds.length > 0) {
            await run("DELETE FROM conversations WHERE id = ANY($1::int[]) AND (SELECT COUNT(*) FROM conversation_members cm WHERE cm.conversation_id = conversations.id) < 2", [convIds]);
        }
        return { status: "deleted" as const, files, evidenceIds };
    });
    if (outcome.status === "last_admin") return "last_admin";

    // Remove uploaded files from disk only after the database deletion commits
    for (const file of outcome.files) removeUploadFile(file.id, file.mime);
    for (const fileId of outcome.evidenceIds) removeEvidenceFile(fileId);
    return "deleted";
}
