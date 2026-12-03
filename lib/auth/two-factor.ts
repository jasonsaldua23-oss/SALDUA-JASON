// Two-step sign-in (2FA)
import { randomInt, timingSafeEqual } from "crypto";
import { one, run, scalar, tx } from "@/lib/db";
import { appUrl, sendMail } from "@/lib/mail";
import { minutesFromNow, nowIso } from "@/lib/time";
import { findUserById, findUserRowById, setTwoFactorEnabled } from "@/models/user.model";
import { lockedUntil, recordLoginAttempt } from "@/models/loginAttempt.model";
import { randomToken, sha256 } from "./crypto";
import { verifyPassword } from "./password";
import { RESEND_COOLDOWN_SECONDS, SIGN_IN_CODE_ATTEMPTS, SIGN_IN_CODE_MINUTES, TRUSTED_DEVICE_DAYS } from "./policy";

export type TwoFactorPolicy = "required" | "optional" | "off";
export const TWO_FACTOR_POLICIES: readonly TwoFactorPolicy[] = ["required", "optional", "off"];
export const TWO_FACTOR_POLICY_LABELS: Record<TwoFactorPolicy, string> = {
    required: "Required for everyone",
    optional: "Optional (members choose)",
    off: "Off for everyone",
};

export const getTwoFactorPolicy = async (): Promise<TwoFactorPolicy> => {
    const value = await scalar<string>("SELECT value FROM settings WHERE key = 'two_factor_policy'");
    return value === "optional" || value === "off" || value === "required" ? value : "required";
}

export const setTwoFactorPolicy = async (policy: TwoFactorPolicy) => {
    await run(`
        INSERT INTO settings (key, value, updated_at) VALUES ('two_factor_policy', $1, $2)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `, [policy, nowIso()]);
}

export const isTwoFactorRequiredForUser = (user: { twoFactorEnabled: boolean }, policy: TwoFactorPolicy) => {
    if (policy === "required") return true;
    if (policy === "off") return false;
    return user.twoFactorEnabled;
}

const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");
const codeHash = (challengeId: string, code: string) => sha256(`${challengeId}:${code}`);

const sendCode = (user: { email: string, firstName: string }, code: string) => sendMail({
    to: user.email,
    subject: "Your Skillbridge sign-in code",
    sensitive: true,
    text: [
        `Hi ${user.firstName},`,
        "",
        `Your sign-in code: ${code}`,
        "",
        `Type it on the sign-in page to finish signing in. It works for ${SIGN_IN_CODE_MINUTES} minutes.`,
        `If you did not just try to sign in, someone may know your password. Change it now: ${appUrl()}/forgot-password`,
    ].join("\n"),
});

interface ChallengeRow { id: string, user_id: number, code_hash: string, next_path: string, attempts: number, sent_at: string, expires_at: string }

const findRow = (token: string | undefined, lock = false) =>
    token ? one<ChallengeRow>(`SELECT * FROM sign_in_challenges WHERE id = $1${lock ? " FOR UPDATE" : ""}`, [sha256(token)]) : Promise.resolve(undefined);

const usable = (row: ChallengeRow) => row.expires_at > nowIso() && row.attempts < SIGN_IN_CODE_ATTEMPTS;

const deleteChallenge = (id: string) => run("DELETE FROM sign_in_challenges WHERE id = $1", [id]);

export const startSignInChallenge = async (user: { id: number, email: string, firstName: string }, nextPath: string) => {
    const token = randomToken();
    const id = sha256(token);
    const code = newCode();
    await tx(async () => {
        // Carry over failed attempts from any still-live challenge so re-submitting the password cannot reset the 5-try cap.
        const existing = await one<{ attempts: number, expires_at: string }>(
            "SELECT attempts, expires_at FROM sign_in_challenges WHERE user_id = $1 FOR UPDATE",
            [user.id],
        );
        const carriedAttempts = existing && existing.expires_at > nowIso() ? existing.attempts : 0;
        await run("DELETE FROM sign_in_challenges WHERE user_id = $1", [user.id]);
        await run(
            "INSERT INTO sign_in_challenges (id, user_id, code_hash, next_path, attempts, sent_at, expires_at) VALUES ($1, $2, $3, $4, $5, $6, $7)",
            [id, user.id, codeHash(id, code), nextPath, carriedAttempts, nowIso(), minutesFromNow(SIGN_IN_CODE_MINUTES)],
        );
    });
    await sendCode(user, code);
    return token;
}

export const findSignInChallenge = async (token: string | undefined) => {
    const row = await findRow(token);
    if (!row || !usable(row)) return undefined;
    return { userId: row.user_id, nextPath: row.next_path, expiresAt: row.expires_at, attemptsLeft: SIGN_IN_CODE_ATTEMPTS - row.attempts };
}

export type CodeCheck =
    | { ok: true, userId: number, nextPath: string }
    | { ok: false, reason: "expired" }
    | { ok: false, reason: "wrong", userId: number, attemptsLeft: number }
    | { ok: false, reason: "blocked", userId: number };

export const checkSignInCode = (token: string | undefined, code: string): Promise<CodeCheck> => tx(async () => {
    // Fix: serialize checks so each failure counts and a successful code is consumed only once.
    const row = await findRow(token, true);
    if (!row) return { ok: false, reason: "expired" };
    if (!usable(row)) {
        await deleteChallenge(row.id);
        return { ok: false, reason: "expired" };
    }
    if (timingSafeEqual(Buffer.from(codeHash(row.id, code.trim())), Buffer.from(row.code_hash))) {
        await deleteChallenge(row.id);
        return { ok: true, userId: row.user_id, nextPath: row.next_path };
    }
    const attempts = row.attempts + 1;
    if (attempts >= SIGN_IN_CODE_ATTEMPTS) {
        await deleteChallenge(row.id);
        return { ok: false, reason: "blocked", userId: row.user_id };
    }
    await run("UPDATE sign_in_challenges SET attempts = $1 WHERE id = $2", [attempts, row.id]);
    return { ok: false, reason: "wrong", userId: row.user_id, attemptsLeft: SIGN_IN_CODE_ATTEMPTS - attempts };
});

export const resendSignInCode = async (token: string | undefined) => {
    const prepared = await tx(async () => {
        const row = await findRow(token, true);
        if (!row || !usable(row)) return { ok: false as const, reason: "expired" as const };
        const waited = (Date.now() - new Date(row.sent_at).getTime()) / 1000;
        if (waited < RESEND_COOLDOWN_SECONDS) return { ok: false as const, reason: "wait" as const, retryInSeconds: Math.ceil(RESEND_COOLDOWN_SECONDS - waited) };

        const user = await findUserById(row.user_id);
        if (!user) return { ok: false as const, reason: "expired" as const };
        const code = newCode();
        const updated = await run(
            "UPDATE sign_in_challenges SET code_hash = $1, sent_at = $2, expires_at = $3 WHERE id = $4",
            [codeHash(row.id, code), nowIso(), minutesFromNow(SIGN_IN_CODE_MINUTES), row.id],
        );
        if (updated.changes === 0) return { ok: false as const, reason: "expired" as const };
        return { ok: true as const, user, code };
    });
    if (!prepared.ok) return prepared;
    await sendCode(prepared.user, prepared.code);
    return { ok: true as const, userId: prepared.user.id };
}

// ---------- trusted devices ----------

export const trustDevice = async (userId: number, userAgent?: string | null) => {
    const token = randomToken();
    const expiresAt = new Date(Date.now() + TRUSTED_DEVICE_DAYS * 86_400_000);
    await run(
        "INSERT INTO trusted_devices (id, user_id, user_agent, expires_at) VALUES ($1, $2, $3, $4)",
        [sha256(token), userId, userAgent?.slice(0, 300) ?? null, expiresAt.toISOString()],
    );
    return { token, expiresAt };
}

export const trustedUntil = (userId: number, token: string | undefined) =>
    token
        ? scalar<string>("SELECT expires_at FROM trusted_devices WHERE id = $1 AND user_id = $2 AND expires_at > $3", [sha256(token), userId, nowIso()])
        : Promise.resolve(undefined);

export const isTrustedDevice = async (userId: number, token: string | undefined) => !!(await trustedUntil(userId, token));

export const countTrustedDevices = async (userId: number) =>
    (await scalar<number>("SELECT COUNT(*) FROM trusted_devices WHERE user_id = $1 AND expires_at > $2", [userId, nowIso()])) ?? 0;

export const forgetTrustedDevices = async (userId: number, exceptToken?: string) => {
    await run("DELETE FROM trusted_devices WHERE user_id = $1 AND id IS DISTINCT FROM $2", [userId, exceptToken ? sha256(exceptToken) : null]);
}

export const cancelSignInChallenges = async (userId: number) => {
    await run("DELETE FROM sign_in_challenges WHERE user_id = $1", [userId]);
}

export type UpdateTwoFactorResult =
    | { ok: true, enabled: boolean }
    | { ok: false, reason: "policy_required" | "policy_off" | "missing_password" | "wrong_password" }
    | { ok: false, reason: "locked", until: Date };

export const updateUserTwoFactor = async (
    userId: number,
    enabled: boolean,
    currentPassword?: string,
    ip: string | null = null,
): Promise<UpdateTwoFactorResult> => {
    const policy = await getTwoFactorPolicy();
    if (policy === "required") return { ok: false, reason: "policy_required" };
    if (policy === "off") return { ok: false, reason: "policy_off" };

    const row = await findUserRowById(userId);
    if (!row) return { ok: false, reason: "wrong_password" };

    if (!enabled) {
        if (!currentPassword) return { ok: false, reason: "missing_password" };
        const until = await lockedUntil(row.email);
        if (until) return { ok: false, reason: "locked", until };
        if (!(await verifyPassword(currentPassword, row.password_hash))) {
            await recordLoginAttempt(row.email, ip, false);
            return { ok: false, reason: "wrong_password" };
        }
    }

    await tx(async () => {
        await setTwoFactorEnabled(userId, enabled);
        if (!enabled) await cancelSignInChallenges(userId);
    });
    return { ok: true, enabled };
}
