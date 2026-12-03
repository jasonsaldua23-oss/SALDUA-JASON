import { one, run } from "@/lib/db";
import { nowIso } from "@/lib/time";
import type { UserRow } from "./user.model";

export const insertSession = async (tokenHash: string, userId: number, expiresAt: string, meta: { userAgent?: string | null, ip?: string | null } = {}) => {
    await run(
        "INSERT INTO sessions (id, user_id, expires_at, user_agent, ip) VALUES ($1, $2, $3, $4, $5)",
        [tokenHash, userId, expiresAt, meta.userAgent?.slice(0, 300) ?? null, meta.ip ?? null],
    );
}

// the signed-in user for a session, or undefined when the session is unknown or expired
export const findSessionUser = (tokenHash: string) =>
    one<UserRow>(`
        SELECT u.* FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.id = $1 AND s.expires_at > $2
    `, [tokenHash, nowIso()]);

export const deleteSession = async (tokenHash: string) => {
    await run("DELETE FROM sessions WHERE id = $1", [tokenHash]);
}

// sign a person out everywhere, optionally keeping the session they are using
export const deleteUserSessions = async (userId: number, exceptTokenHash?: string) => {
    await run("DELETE FROM sessions WHERE user_id = $1 AND id IS DISTINCT FROM $2", [userId, exceptTokenHash ?? null]);
}

export const deleteExpiredSessions = async () => {
    await run("DELETE FROM sessions WHERE expires_at <= $1", [nowIso()]);
}
