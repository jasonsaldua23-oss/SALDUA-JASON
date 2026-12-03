import { one, run, scalar, tx } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/auth/crypto";
import { minutesFromNow, nowIso } from "@/lib/time";

export type EmailTokenKind = "verify_email" | "reset_password";

// a new link replaces any unused one of the same kind, so only the latest email works
export const issueEmailToken = async (userId: number, kind: EmailTokenKind, validMinutes: number) => {
    const token = randomToken();
    await tx(async () => {
        await run("UPDATE email_tokens SET used_at = $1 WHERE user_id = $2 AND kind = $3 AND used_at IS NULL", [nowIso(), userId, kind]);
        await run(
            "INSERT INTO email_tokens (user_id, kind, token_hash, expires_at) VALUES ($1, $2, $3, $4)",
            [userId, kind, sha256(token), minutesFromNow(validMinutes)],
        );
    });
    return token;
}

// returns the user id once; the same link cannot be used twice
export const consumeEmailToken = async (token: string, kind: EmailTokenKind) => {
    const now = nowIso();
    const result = await one<{ user_id: number }>(`
        UPDATE email_tokens SET used_at = $1
        WHERE token_hash = $2 AND kind = $3 AND used_at IS NULL AND expires_at > $4
        RETURNING user_id
    `, [now, sha256(token), kind, now]);
    return result?.user_id;
}

// checks a link without using it up (to show the reset form only for a working link)
export const isEmailTokenValid = async (token: string, kind: EmailTokenKind) =>
    !!(await one("SELECT 1 FROM email_tokens WHERE token_hash = $1 AND kind = $2 AND used_at IS NULL AND expires_at > $3", [sha256(token), kind, nowIso()]));

export const lastEmailTokenAt = async (userId: number, kind: EmailTokenKind) =>
    (await scalar<string | null>("SELECT MAX(created_at) FROM email_tokens WHERE user_id = $1 AND kind = $2", [userId, kind])) ?? null;
