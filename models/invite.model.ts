// Employer invitations from career services.
import { all, one, run, scalar } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/auth/crypto";
import { nowIso } from "@/lib/time";

export const INVITE_DAYS = 14;

export type InviteState = "pending" | "accepted" | "expired" | "withdrawn";

export interface IInvite {
    id: number,
    email: string,
    orgName: string,
    message: string,
    invitedBy: number | null,
    inviterName: string | null,
    expiresAt: string,
    acceptedUserId: number | null,
    acceptedSlug: string | null,
    acceptedAt: string | null,
    revokedAt: string | null,
    sentAt: string,
    createdAt: string,
    state: InviteState,
}

type InviteRow = Omit<IInvite, "state">;

const stateOf = (row: InviteRow): InviteState =>
    row.acceptedAt ? "accepted" : row.revokedAt ? "withdrawn" : row.expiresAt <= nowIso() ? "expired" : "pending";

const SELECT = `
    SELECT i.id, i.email, i.org_name AS "orgName", i.message, i.invited_by AS "invitedBy",
           CASE WHEN a.id IS NULL THEN NULL ELSE a.first_name || ' ' || a.last_name END AS "inviterName",
           i.expires_at AS "expiresAt", i.accepted_user_id AS "acceptedUserId", e.slug AS "acceptedSlug", i.accepted_at AS "acceptedAt",
           i.revoked_at AS "revokedAt", i.sent_at AS "sentAt", i.created_at AS "createdAt"
    FROM employer_invites i LEFT JOIN users a ON a.id = i.invited_by LEFT JOIN users e ON e.id = i.accepted_user_id`;

const daysFromNow = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

// returns the new invitation and the token for its link (only a hash is stored)
export const createInvite = async (input: { email: string, orgName: string, message: string, invitedBy: number }) => {
    const token = randomToken();
    const id = await scalar<number>(`
        INSERT INTO employer_invites (email, org_name, message, token_hash, invited_by, expires_at)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id
    `, [input.email.trim().toLowerCase(), input.orgName.trim(), input.message.trim(), sha256(token), input.invitedBy, daysFromNow(INVITE_DAYS)]);
    return { id: id!, token };
}

// a new link for a pending or expired invitation; the old link stops working
export const renewInvite = async (id: number) => {
    const token = randomToken();
    const changed = (await run(`
        UPDATE employer_invites SET token_hash = $1, expires_at = $2, sent_at = $3
        WHERE id = $4 AND accepted_at IS NULL AND revoked_at IS NULL
    `, [sha256(token), daysFromNow(INVITE_DAYS), nowIso(), id])).changes;
    return changed ? token : undefined;
}

export const revokeInvite = async (id: number) =>
    (await run("UPDATE employer_invites SET revoked_at = $1 WHERE id = $2 AND accepted_at IS NULL AND revoked_at IS NULL", [nowIso(), id])).changes > 0;

export const getInvite = async (id: number) => {
    const row = await one<InviteRow>(`${SELECT} WHERE i.id = $1`, [id]);
    return row && { ...row, state: stateOf(row) };
}

// the invitation behind a link, while it can still be used
export const findUsableInvite = async (token: string) => {
    const row = await one<InviteRow>(`${SELECT} WHERE i.token_hash = $1`, [sha256(token)]);
    const invite = row && { ...row, state: stateOf(row) };
    return invite?.state === "pending" ? invite : undefined;
}

// marks the invitation used by the new account; false if someone used it first
export const acceptInvite = async (id: number, userId: number) => {
    const now = nowIso();
    return (await run(`
        UPDATE employer_invites SET accepted_user_id = $1, accepted_at = $2
        WHERE id = $3 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > $4
    `, [userId, now, id, now])).changes > 0;
}

// the invitation an employer joined through, if any
export const inviteAcceptedBy = async (userId: number) => {
    const row = await one<InviteRow>(`${SELECT} WHERE i.accepted_user_id = $1`, [userId]);
    return row && { ...row, state: stateOf(row) };
}

export const listInvites = async () =>
    (await all<InviteRow>(`${SELECT} ORDER BY i.created_at DESC, i.id DESC LIMIT 200`)).map((row) => ({ ...row, state: stateOf(row) }));

// an invitation still open for this address (so it is not invited twice)
export const hasOpenInvite = async (email: string) =>
    !!(await one("SELECT 1 FROM employer_invites WHERE email = $1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > $2", [email.trim().toLowerCase(), nowIso()]));
