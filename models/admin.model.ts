// What career services needs to run Skillbridge: statistics, people, moderation and the catalogue.
import { all, isUniqueViolation, one, run, scalar, tx } from "@/lib/db";
import { normalizeCredential } from "@/lib/catalogue";
import type { Role } from "@/lib/constants";
import type { MatchWeights } from "@/lib/matching";
import { containsPattern } from "@/lib/sql";
import { manilaToday } from "@/lib/personal";
import { nowIso } from "@/lib/time";
import type { UserStatus } from "./user.model";

const count = async (sql: string, params: (string | number)[] = []) => (await scalar<number>(sql, params)) ?? 0;

// ---------- statistics ----------

export const adminStats = async () => {
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const [
        alumni, employers, pending, suspended, activeLast30, openJobs, applications, hired,
        postsLast30, connections, mentorships, plans, planStepsDone, tracerResponses, openReports,
    ] = await Promise.all([
        count("SELECT COUNT(*) FROM users WHERE role = 'alumni' AND status = 'active'"),
        count("SELECT COUNT(*) FROM users WHERE role = 'employer' AND status = 'active'"),
        count("SELECT COUNT(*) FROM users WHERE status = 'pending'"),
        count("SELECT COUNT(*) FROM users WHERE status = 'suspended'"),
        count("SELECT COUNT(*) FROM users WHERE last_seen_at >= $1", [since]),
        count("SELECT COUNT(*) FROM jobs WHERE status = 'open' AND hidden_at IS NULL AND (closes_on IS NULL OR closes_on >= $1)", [manilaToday()]),
        count("SELECT COUNT(*) FROM applications WHERE withdrawn_at IS NULL"),
        count("SELECT COUNT(*) FROM applications WHERE status = 'hired' AND withdrawn_at IS NULL"),
        count("SELECT COUNT(*) FROM posts WHERE created_at >= $1 AND hidden_at IS NULL", [since]),
        count("SELECT COUNT(*) FROM connections WHERE status = 'accepted'"),
        count("SELECT COUNT(*) FROM mentorships WHERE status = 'accepted'"),
        count("SELECT COUNT(*) FROM plans"),
        count("SELECT COUNT(*) FROM plan_items WHERE status = 'done'"),
        count("SELECT COUNT(*) FROM tracer_responses t JOIN users u ON u.id = t.user_id WHERE u.status = 'active'"),
        count("SELECT COUNT(*) FROM reports WHERE status = 'open'"),
    ]);
    return {
        alumni, employers, pending, suspended, activeLast30, openJobs, applications, hired,
        postsLast30, connections, mentorships, plans, planStepsDone, tracerResponses, openReports,
    };
}

export const employmentBreakdown = () =>
    all<{ status: string, n: number }>(`
        SELECT COALESCE(pr.employment_status, 'Not answered yet') AS status, COUNT(*) AS n
        FROM users u JOIN profiles pr ON pr.user_id = u.id
        WHERE u.role = 'alumni' AND u.status = 'active' GROUP BY 1 ORDER BY n DESC
    `);

// ---------- people ----------

export const ADMIN_PAGE_SIZE = 25;

export type AdminUserRow = {
    id: number, slug: string, firstName: string, lastName: string, email: string, role: Role, status: UserStatus,
    createdAt: string, lastSeenAt: string | null, emailVerifiedAt: string | null, detail: string | null,
};

export const searchUsers = async (filters: { q?: string, role?: Role, status?: UserStatus, page?: number }) => {
    const where: string[] = [];
    const params: (string | number)[] = [];
    const p = (v: string | number) => { params.push(v); return `$${params.length}`; };
    if (filters.q) {
        const pat = p(containsPattern(filters.q));
        where.push(`((u.first_name || ' ' || u.last_name) ILIKE ${pat} ESCAPE '\\' OR u.email ILIKE ${pat} ESCAPE '\\' OR ep.org_name ILIKE ${pat} ESCAPE '\\')`);
    }
    if (filters.role) where.push(`u.role = ${p(filters.role)}`);
    if (filters.status) where.push(`u.status = ${p(filters.status)}`);
    const from = `FROM users u LEFT JOIN profiles pr ON pr.user_id = u.id LEFT JOIN employer_profiles ep ON ep.user_id = u.id
        ${where.length ? `WHERE ${where.join(" AND ")}` : ""}`;
    const total = await count(`SELECT COUNT(*) ${from}`, params);
    const page = Math.max(1, filters.page ?? 1);
    const lim = `$${params.length + 1}`, off = `$${params.length + 2}`;
    const users = await all<AdminUserRow>(`
        SELECT u.id, u.slug, u.first_name AS "firstName", u.last_name AS "lastName", u.email, u.role, u.status, u.created_at AS "createdAt",
               u.last_seen_at AS "lastSeenAt", u.email_verified_at AS "emailVerifiedAt",
               CASE WHEN u.role = 'employer' THEN ep.org_name WHEN pr.program IS NOT NULL THEN pr.program || ' ' || pr.grad_year END AS detail
        ${from} ORDER BY u.created_at DESC, u.id DESC LIMIT ${lim} OFFSET ${off}
    `, [...params, ADMIN_PAGE_SIZE, (page - 1) * ADMIN_PAGE_SIZE]);
    return { users, total, page, pageCount: Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE)) };
}

export const countActiveAdmins = () => count("SELECT COUNT(*) FROM users WHERE role = 'admin' AND status = 'active'");

export const setSuspended = (userId: number, suspended: boolean) =>
    tx(async () => {
        const changed = (await run(
            "UPDATE users SET status = $1, updated_at = $2 WHERE id = $3 AND status = $4",
            [suspended ? "suspended" : "active", nowIso(), userId, suspended ? "active" : "suspended"],
        )).changes > 0;
        if (changed && suspended) {
            await run("DELETE FROM sessions WHERE user_id = $1", [userId]);
            await run("DELETE FROM trusted_devices WHERE user_id = $1", [userId]);
            await run("DELETE FROM sign_in_challenges WHERE user_id = $1", [userId]);
        }
        return changed;
    });

export const rolesAvailableTo = async (userId: number): Promise<Role[]> => {
    const [hasAlumni, hasEmployer] = await Promise.all([
        one("SELECT 1 FROM profiles WHERE user_id = $1 AND program IS NOT NULL AND grad_year IS NOT NULL", [userId]),
        one("SELECT 1 FROM employer_profiles WHERE user_id = $1", [userId]),
    ]);
    return [...(hasAlumni ? ["alumni" as const] : []), ...(hasEmployer ? ["employer" as const] : []), "admin"];
}

export const setRole = async (userId: number, role: Role) =>
    (await run("UPDATE users SET role = $1, updated_at = $2 WHERE id = $3", [role, nowIso(), userId])).changes > 0;

// ---------- moderation ----------

export type ModerationPost = {
    id: number, body: string, createdAt: string, hiddenAt: string | null, authorName: string, authorSlug: string, reports: number,
};

export const listPostsForModeration = (filters: { q?: string, show?: "all" | "hidden" | "reported", page?: number }) => {
    const where: string[] = [];
    const params: (string | number)[] = [];
    const p = (v: string | number) => { params.push(v); return `$${params.length}`; };
    if (filters.q) where.push(`p.body ILIKE ${p(containsPattern(filters.q))} ESCAPE '\\'`);
    if (filters.show === "hidden") where.push("p.hidden_at IS NOT NULL");
    if (filters.show === "reported") where.push("EXISTS (SELECT 1 FROM reports r WHERE r.target_type = 'post' AND r.target_id = p.id AND r.status = 'open')");
    const page = Math.max(1, filters.page ?? 1);
    const lim = p(ADMIN_PAGE_SIZE + 1), off = p((page - 1) * ADMIN_PAGE_SIZE);
    return all<ModerationPost>(`
        SELECT p.id, p.body, p.created_at AS "createdAt", p.hidden_at AS "hiddenAt", u.first_name || ' ' || u.last_name AS "authorName", u.slug AS "authorSlug",
               (SELECT COUNT(*) FROM reports r WHERE r.target_type = 'post' AND r.target_id = p.id AND r.status = 'open') AS reports
        FROM posts p JOIN users u ON u.id = p.author_id
        ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
        ORDER BY p.created_at DESC LIMIT ${lim} OFFSET ${off}
    `, params);
}

export const setPostHidden = async (postId: number, adminId: number, hidden: boolean) =>
    (await run("UPDATE posts SET hidden_at = $1, hidden_by = $2 WHERE id = $3", [hidden ? nowIso() : null, hidden ? adminId : null, postId])).changes > 0;

export const setCommentHidden = async (commentId: number, hidden: boolean) =>
    (await run("UPDATE comments SET hidden_at = $1 WHERE id = $2", [hidden ? nowIso() : null, commentId])).changes > 0;

export type ModerationJob = {
    id: number, title: string, orgName: string, status: "open" | "closed", createdAt: string, hiddenAt: string | null,
    posterName: string, posterSlug: string, applicants: number, reports: number,
};

export const listJobsForModeration = (filters: { q?: string, show?: "all" | "hidden" | "reported", page?: number }) => {
    const where: string[] = [];
    const params: (string | number)[] = [];
    const p = (v: string | number) => { params.push(v); return `$${params.length}`; };
    if (filters.q) {
        const pat = p(containsPattern(filters.q));
        where.push(`(j.title ILIKE ${pat} ESCAPE '\\' OR j.org_name ILIKE ${pat} ESCAPE '\\')`);
    }
    if (filters.show === "hidden") where.push("j.hidden_at IS NOT NULL");
    if (filters.show === "reported") where.push("EXISTS (SELECT 1 FROM reports r WHERE r.target_type = 'job' AND r.target_id = j.id AND r.status = 'open')");
    const page = Math.max(1, filters.page ?? 1);
    const lim = p(ADMIN_PAGE_SIZE + 1), off = p((page - 1) * ADMIN_PAGE_SIZE);
    return all<ModerationJob>(`
        SELECT j.id, j.title, j.org_name AS "orgName", j.status, j.created_at AS "createdAt", j.hidden_at AS "hiddenAt",
               u.first_name || ' ' || u.last_name AS "posterName", u.slug AS "posterSlug",
               (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id AND a.withdrawn_at IS NULL) AS applicants,
               (SELECT COUNT(*) FROM reports r WHERE r.target_type = 'job' AND r.target_id = j.id AND r.status = 'open') AS reports
        FROM jobs j JOIN users u ON u.id = j.poster_id
        ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
        ORDER BY j.created_at DESC LIMIT ${lim} OFFSET ${off}
    `, params);
}

export const setJobHidden = async (jobId: number, adminId: number, hidden: boolean) =>
    (await run(
        "UPDATE jobs SET hidden_at = $1, hidden_by = $2, updated_at = $3 WHERE id = $4",
        [hidden ? nowIso() : null, hidden ? adminId : null, nowIso(), jobId],
    )).changes > 0;

// ---------- reports ----------

export type ReportStatus = "open" | "kept" | "removed";
export type ReportGroup = {
    targetType: "post" | "comment" | "job" | "user" | "message",
    targetId: number,
    reports: { id: number, reason: string, details: string, reporterName: string, createdAt: string }[],
    preview: { text: string, href: string | null, owner: string | null, ownerId: number | null, gone: boolean },
    status: ReportStatus,
    handledAt: string | null,
};

const previewOf = async (type: ReportGroup["targetType"], id: number): Promise<ReportGroup["preview"]> => {
    const fetchOne = (sql: string) => one<{ text: string, owner: string, ownerId: number, extra?: number }>(sql, [id]);
    switch (type) {
        case "post": {
            const row = await fetchOne('SELECT p.body AS text, u.first_name || \' \' || u.last_name AS owner, u.id AS "ownerId" FROM posts p JOIN users u ON u.id = p.author_id WHERE p.id = $1');
            return row ? { ...row, href: `/posts/${id}`, gone: false } : { text: "This post was deleted.", href: null, owner: null, ownerId: null, gone: true };
        }
        case "comment": {
            const row = await fetchOne('SELECT c.body AS text, u.first_name || \' \' || u.last_name AS owner, u.id AS "ownerId", c.post_id AS extra FROM comments c JOIN users u ON u.id = c.author_id WHERE c.id = $1');
            return row ? { text: row.text, owner: row.owner, ownerId: row.ownerId, href: `/posts/${row.extra}`, gone: false } : { text: "This comment was deleted.", href: null, owner: null, ownerId: null, gone: true };
        }
        case "job": {
            const row = await fetchOne('SELECT j.title || \' · \' || j.org_name AS text, u.first_name || \' \' || u.last_name AS owner, u.id AS "ownerId" FROM jobs j JOIN users u ON u.id = j.poster_id WHERE j.id = $1');
            return row ? { ...row, href: `/jobs/${id}`, gone: false } : { text: "This job was deleted.", href: null, owner: null, ownerId: null, gone: true };
        }
        case "user": {
            const row = await one<{ text: string, slug: string }>("SELECT first_name || ' ' || last_name AS text, slug FROM users WHERE id = $1", [id]);
            return row ? { text: row.text, owner: row.text, ownerId: id, href: `/u/${row.slug}`, gone: false } : { text: "This account was deleted.", href: null, owner: null, ownerId: null, gone: true };
        }
        case "message": {
            const row = await fetchOne('SELECT m.body AS text, u.first_name || \' \' || u.last_name AS owner, u.id AS "ownerId" FROM messages m JOIN users u ON u.id = m.sender_id WHERE m.id = $1');
            return row ? { ...row, href: null, gone: false } : { text: "This message was deleted.", href: null, owner: null, ownerId: null, gone: true };
        }
    }
}

export const listReportGroups = async (status: "open" | "handled") => {
    const rows = await all<{
        id: number, target_type: ReportGroup["targetType"], target_id: number, reason: string, details: string, status: ReportStatus,
        handled_at: string | null, created_at: string, reporterName: string,
    }>(`
        SELECT r.id, r.target_type, r.target_id, r.reason, r.details, r.status, r.handled_at, r.created_at, u.first_name || ' ' || u.last_name AS "reporterName"
        FROM reports r JOIN users u ON u.id = r.reporter_id
        WHERE ${status === "open" ? "r.status = 'open'" : "r.status <> 'open'"}
        ORDER BY r.created_at ${status === "open" ? "ASC" : "DESC"} LIMIT 300
    `);
    const groups = new Map<string, ReportGroup>();
    for (const row of rows) {
        const key = `${row.target_type}:${row.target_id}`;
        if (!groups.has(key)) {
            groups.set(key, {
                targetType: row.target_type, targetId: row.target_id, reports: [],
                preview: await previewOf(row.target_type, row.target_id), status: row.status, handledAt: row.handled_at,
            });
        }
        groups.get(key)!.reports.push({ id: row.id, reason: row.reason, details: row.details, reporterName: row.reporterName, createdAt: row.created_at });
    }
    return Array.from(groups.values());
}

export const closeReports = async (targetType: string, targetId: number, adminId: number, decision: "kept" | "removed") =>
    (await run(
        "UPDATE reports SET status = $1, handled_by = $2, handled_at = $3 WHERE target_type = $4 AND target_id = $5 AND status = 'open'",
        [decision, adminId, nowIso(), targetType, targetId],
    )).changes;

export const deleteMessage = (messageId: number) =>
    tx(async () => {
        const row = await one<{ conversation_id: number }>("DELETE FROM messages WHERE id = $1 RETURNING conversation_id", [messageId]);
        if (!row) return false;
        const latest = await scalar<string>("SELECT MAX(created_at) FROM messages WHERE conversation_id = $1", [row.conversation_id]);
        await run("UPDATE conversations SET last_message_at = $1 WHERE id = $2", [latest ?? null, row.conversation_id]);
        return true;
    });

// ---------- catalogue ----------

export type CatalogueSkill = { id: number, name: string, category: string, active: boolean, people: number, jobs: number };

export const listSkillsForAdmin = async () =>
    (await all<Omit<CatalogueSkill, "active"> & { active: number }>(`
        SELECT s.id, s.name, s.category, s.active,
               (SELECT COUNT(*) FROM user_skills us WHERE us.skill_id = s.id) AS people,
               (SELECT COUNT(*) FROM job_skills js WHERE js.skill_id = s.id) AS jobs
        FROM skills s ORDER BY s.category, s.name
    `)).map((row) => ({ ...row, active: !!row.active }));

export const addSkill = async (name: string, category: string) =>
    (await run("INSERT INTO skills (name, category) VALUES ($1, $2) ON CONFLICT (name) DO NOTHING", [name, category])).changes > 0;

export const setSkillActive = async (skillId: number, active: boolean) =>
    (await run("UPDATE skills SET active = $1 WHERE id = $2", [active ? 1 : 0, skillId])).changes > 0;

export type CatalogueCredential = { id: number, name: string, active: boolean, reviewed: boolean, holders: number, jobs: number };

export const listCredentialsForAdmin = async () =>
    (await all<Omit<CatalogueCredential, "active" | "reviewed"> & { active: number, reviewed: boolean }>(`
        SELECT c.id, c.name, c.active, (c.created_by IS NULL) AS reviewed,
               (SELECT COUNT(*) FROM certifications ce WHERE ce.credential_id = c.id) AS holders,
               (SELECT COUNT(*) FROM job_credentials jc WHERE jc.credential_id = c.id) AS jobs
        FROM credentials c ORDER BY (c.created_by IS NULL), c.name
    `)).map((row) => ({ ...row, active: !!row.active, reviewed: !!row.reviewed }));

export const reviewCredential = async (credentialId: number, name: string) => {
    const normalized = normalizeCredential(name);
    const clash = await one("SELECT id FROM credentials WHERE normalized_name = $1 AND id <> $2", [normalized, credentialId]);
    if (clash) return false;
    try {
        return (await run("UPDATE credentials SET name = $1, normalized_name = $2, created_by = NULL, active = 1 WHERE id = $3", [name, normalized, credentialId])).changes > 0;
    } catch (error) {
        if (isUniqueViolation(error)) return false;
        throw error;
    }
}

export const setCredentialActive = async (credentialId: number, active: boolean) =>
    (await run("UPDATE credentials SET active = $1 WHERE id = $2", [active ? 1 : 0, credentialId])).changes > 0;

// ---------- settings ----------

export const saveMatchWeights = (weights: MatchWeights) =>
    run(
        "INSERT INTO settings (key, value, updated_at) VALUES ('match_weights', $1, $2) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        [JSON.stringify(weights), nowIso()],
    );

export const countPendingVerifications = () => count("SELECT COUNT(*) FROM users WHERE status = 'pending'");
export const countOpenReports = () => count("SELECT COUNT(DISTINCT target_type || ':' || target_id) FROM reports WHERE status = 'open'");
