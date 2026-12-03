import { all, isUniqueViolation, one, pluck, run, scalar, tx } from "@/lib/db";
import type { Role } from "@/lib/constants";
import { nowIso } from "@/lib/time";

export type UserStatus = "unverified_email" | "onboarding" | "pending" | "active" | "rejected" | "suspended";

// everything about a user except the password hash, safe to pass to pages
export interface IUser {
    id: number,
    email: string,
    role: Role,
    firstName: string,
    lastName: string,
    slug: string,
    status: UserStatus,
    emailVerifiedAt: string | null,
    submittedAt: string | null,
    verifiedAt: string | null,
    rejectionReason: string | null,
    lastSeenAt: string | null,
    createdAt: string,
    welcomePending: boolean,     // joined through the sign-up form and has not seen the welcome message yet
    readReceipts: boolean,       // shows "Seen" and "typing…" in messages (and sees others')
    twoFactorEnabled: boolean,   // per-user preference when career services sets 2FA policy to "optional"
}

export interface UserRow {
    id: number,
    email: string,
    password_hash: string,
    role: Role,
    first_name: string,
    last_name: string,
    slug: string,
    status: UserStatus,
    email_verified_at: string | null,
    submitted_at: string | null,
    verified_at: string | null,
    rejection_reason: string | null,
    last_seen_at: string | null,
    created_at: string,
    welcome_pending: number,
    read_receipts: number,
    two_factor_enabled: number,
}

export const toUser = (row: UserRow): IUser => ({
    id: row.id,
    email: row.email,
    role: row.role,
    firstName: row.first_name,
    lastName: row.last_name,
    slug: row.slug,
    status: row.status,
    emailVerifiedAt: row.email_verified_at,
    submittedAt: row.submitted_at,
    verifiedAt: row.verified_at,
    rejectionReason: row.rejection_reason,
    lastSeenAt: row.last_seen_at,
    createdAt: row.created_at,
    welcomePending: row.welcome_pending === 1,
    readReceipts: row.read_receipts !== 0,
    twoFactorEnabled: row.two_factor_enabled !== 0,
});

export const setReadReceipts = async (userId: number, on: boolean) =>
    (await run("UPDATE users SET read_receipts = $1, updated_at = $2 WHERE id = $3", [on ? 1 : 0, nowIso(), userId])).changes > 0;

export const setTwoFactorEnabled = async (userId: number, enabled: boolean) =>
    (await run("UPDATE users SET two_factor_enabled = $1, updated_at = $2 WHERE id = $3", [enabled ? 1 : 0, nowIso(), userId])).changes > 0;

export const findUserRowByEmail = (email: string) =>
    one<UserRow>("SELECT * FROM users WHERE email = $1", [email.trim()]);

export const findUserById = async (id: number) => {
    const row = await one<UserRow>("SELECT * FROM users WHERE id = $1", [id]);
    return row ? toUser(row) : undefined;
}

export const findUserBySlug = async (slug: string) => {
    const row = await one<UserRow>("SELECT * FROM users WHERE slug = $1", [slug]);
    return row ? toUser(row) : undefined;
}

export const findUserRowById = (id: number) =>
    one<UserRow>("SELECT * FROM users WHERE id = $1", [id]);

const slugify = (text: string) =>
    text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
        .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "member";

// "Pia Aquino" -> pia-aquino, then pia-aquino-2, pia-aquino-3, ...
export const uniqueSlug = async (firstName: string, lastName: string) => {
    const base = slugify(`${firstName} ${lastName}`);
    const taken = new Set(await pluck<string>("SELECT slug FROM users WHERE slug = $1 OR slug LIKE $2", [base, `${base}-%`]));
    if (!taken.has(base)) return base;
    let n = 2;
    while (taken.has(`${base}-${n}`)) n++;
    return `${base}-${n}`;
}

export const insertUser = async (user: {
    email: string,
    passwordHash: string,
    role: Role,
    firstName: string,
    lastName: string,
    status?: UserStatus,
    emailVerified?: boolean,
    welcome?: boolean,
}) => {
    const now = nowIso();
    for (let attempt = 1; ; attempt++) {
        try {
            const slug = await uniqueSlug(user.firstName, user.lastName);
            const id = await tx(() => scalar<number>(`
                INSERT INTO users (email, password_hash, role, first_name, last_name, slug, status, email_verified_at, welcome_pending)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
                RETURNING id
            `, [
                user.email.trim().toLowerCase(), user.passwordHash, user.role, user.firstName.trim(), user.lastName.trim(),
                slug, user.status ?? "unverified_email", user.emailVerified ? now : null, user.welcome ? 1 : 0,
            ]));
            return id!;
        } catch (error) {
            const slugTaken = isUniqueViolation(error, "users_slug_key");
            if (!slugTaken || attempt === 5) throw error;
        }
    }
}

export const updatePasswordHash = async (userId: number, passwordHash: string) => {
    await run("UPDATE users SET password_hash = $1, updated_at = $2 WHERE id = $3", [passwordHash, nowIso(), userId]);
}

export const markEmailVerified = async (userId: number) => {
    const now = nowIso();
    await run(`
        UPDATE users SET email_verified_at = COALESCE(email_verified_at, $1),
               status = CASE WHEN status = 'unverified_email' THEN (CASE WHEN role = 'admin' THEN 'active' ELSE 'onboarding' END) ELSE status END,
               updated_at = $2
        WHERE id = $3
    `, [now, now, userId]);
}

export const updateNames = async (userId: number, firstName: string, lastName: string) => {
    await run("UPDATE users SET first_name = $1, last_name = $2, updated_at = $3 WHERE id = $4", [firstName.trim(), lastName.trim(), nowIso(), userId]);
}

export const markWelcomed = async (userId: number) =>
    (await run("UPDATE users SET welcome_pending = 0 WHERE id = $1 AND welcome_pending = 1", [userId])).changes > 0;

export const markSubmitted = async (userId: number) => {
    const now = nowIso();
    await run(`
        UPDATE users SET status = 'pending', submitted_at = $1, rejection_reason = NULL, updated_at = $2
        WHERE id = $3 AND status IN ('onboarding', 'pending', 'rejected')
    `, [now, now, userId]);
}

export const setVerificationDecision = async (userId: number, adminId: number, decision: "active" | "rejected", reason?: string) => {
    const now = nowIso();
    const result = await run(`
        UPDATE users SET status = $1, verified_at = $2, verified_by = $3, rejection_reason = $4, updated_at = $5
        WHERE id = $6 AND status = 'pending'
    `, [decision, decision === "active" ? now : null, adminId, decision === "rejected" ? reason ?? null : null, now, userId]);
    return result.changes > 0;
}

export const touchLastSeen = async (userId: number) => {
    await run(`
        UPDATE users SET last_seen_at = $1
        WHERE id = $2 AND (last_seen_at IS NULL OR last_seen_at < $3)
    `, [nowIso(), userId, new Date(Date.now() - 5 * 60_000).toISOString()]);
}

export const listUsersByStatus = async (status: UserStatus) => {
    const rows = await all<UserRow>("SELECT * FROM users WHERE status = $1 ORDER BY submitted_at, id", [status]);
    return rows.map(toUser);
}

export const countUsersByStatus = async () => {
    const rows = await all<{ status: UserStatus, n: number }>("SELECT status, COUNT(*) AS n FROM users GROUP BY status");
    return Object.fromEntries(rows.map((row) => [row.status, row.n])) as Partial<Record<UserStatus, number>>;
}

export const listAdminEmails = () =>
    pluck<string>("SELECT email FROM users WHERE role = 'admin' AND status = 'active'");
