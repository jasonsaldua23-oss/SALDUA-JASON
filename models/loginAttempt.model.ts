import { pluck, run } from "@/lib/db";
import { LOCKOUT_ATTEMPTS, LOCKOUT_WINDOW_MINUTES } from "@/lib/auth/policy";
import { minutesAgo } from "@/lib/time";

export const recordLoginAttempt = async (email: string, ip: string | null, success: boolean) => {
    await run("INSERT INTO login_attempts (email, ip, success) VALUES ($1, $2, $3)", [email.trim().toLowerCase(), ip, success ? 1 : 0]);
}

export const lockEmail = async (email: string, ip: string | null) => {
    const normalized = email.trim().toLowerCase();
    for (let i = 0; i < LOCKOUT_ATTEMPTS; i++) {
        await run("INSERT INTO login_attempts (email, ip, success) VALUES ($1, $2, 0)", [normalized, ip]);
    }
}

// When the email has LOCKOUT_ATTEMPTS failures inside the window (and no success since), returns when the lock ends.
export const lockedUntil = async (email: string) => {
    const failures = await pluck<string>(`
        SELECT created_at FROM login_attempts
        WHERE email = $1 AND success = 0 AND created_at > $2
          AND created_at > COALESCE((SELECT MAX(created_at) FROM login_attempts WHERE email = $3 AND success = 1), '')
        ORDER BY created_at DESC
        LIMIT $4
    `, [email.trim(), minutesAgo(LOCKOUT_WINDOW_MINUTES), email.trim(), LOCKOUT_ATTEMPTS]);

    if (failures.length < LOCKOUT_ATTEMPTS) return null;
    const oldest = new Date(failures[failures.length - 1]);
    return new Date(oldest.getTime() + LOCKOUT_WINDOW_MINUTES * 60_000);
}
