import { all, isUniqueViolation, one, pluck, run, scalar, tx } from "@/lib/db";
import { nowIso } from "@/lib/time";
import type { Role } from "@/lib/constants";

export type ConnectionState =
    | { state: "none" }
    | { state: "connected", id: number }
    | { state: "sent", id: number }
    | { state: "received", id: number };

export interface IPersonCard {
    id: number,
    slug: string,
    firstName: string,
    lastName: string,
    role: Role,
    headline: string,
    photoFileId: string | null,
    program: string | null,
    gradYear: number | null,
}

export const PERSON_COLUMNS = `u.id, u.slug, u.first_name AS "firstName", u.last_name AS "lastName", u.role, COALESCE(pr.headline, '') AS headline,
    pr.photo_file_id AS "photoFileId", pr.program, pr.grad_year AS "gradYear"`;

const findBetween = (a: number, b: number) =>
    one<{ id: number, requester_id: number, addressee_id: number, status: "pending" | "accepted" }>(`
        SELECT id, requester_id, addressee_id, status FROM connections
        WHERE LEAST(requester_id, addressee_id) = LEAST($1::int, $2::int)
          AND GREATEST(requester_id, addressee_id) = GREATEST($1::int, $2::int)
    `, [a, b]);

export const connectionState = async (viewerId: number, otherId: number): Promise<ConnectionState> => {
    const row = await findBetween(viewerId, otherId);
    if (!row) return { state: "none" };
    if (row.status === "accepted") return { state: "connected", id: row.id };
    return row.requester_id === viewerId ? { state: "sent", id: row.id } : { state: "received", id: row.id };
}

export const sendRequest = (fromId: number, toId: number): Promise<"sent" | "accepted" | "exists"> =>
    tx(async () => {
        const existing = await findBetween(fromId, toId);
        if (!existing) {
            try {
                await tx(() => run("INSERT INTO connections (requester_id, addressee_id) VALUES ($1, $2)", [fromId, toId]));
                return "sent" as const;
            } catch (error) {
                if (!isUniqueViolation(error)) throw error;
                const raced = await findBetween(fromId, toId);
                if (raced && raced.status === "pending" && raced.addressee_id === fromId) {
                    const accepted = await run("UPDATE connections SET status = 'accepted', responded_at = $1 WHERE id = $2 AND status = 'pending'", [nowIso(), raced.id]);
                    if (accepted.changes > 0) return "accepted" as const;
                }
                return "exists" as const;
            }
        }
        if (existing.status === "pending" && existing.addressee_id === fromId) {
            const accepted = await run("UPDATE connections SET status = 'accepted', responded_at = $1 WHERE id = $2 AND status = 'pending'", [nowIso(), existing.id]);
            if (accepted.changes > 0) return "accepted" as const;
        }
        return "exists" as const;
    });

export const respondToRequest = (userId: number, connectionId: number, accept: boolean) =>
    tx(async () => {
        const row = await one<{ requester_id: number }>(
            "SELECT requester_id FROM connections WHERE id = $1 AND addressee_id = $2 AND status = 'pending' FOR UPDATE",
            [connectionId, userId],
        );
        if (!row) return undefined;
        const result = accept
            ? await run("UPDATE connections SET status = 'accepted', responded_at = $1 WHERE id = $2 AND status = 'pending'", [nowIso(), connectionId])
            : await run("DELETE FROM connections WHERE id = $1 AND status = 'pending'", [connectionId]);
        return result.changes > 0 ? row.requester_id : undefined;
    });

export const withdrawRequest = async (userId: number, connectionId: number) =>
    (await run("DELETE FROM connections WHERE id = $1 AND requester_id = $2 AND status = 'pending'", [connectionId, userId])).changes > 0;

export const removeConnection = async (userId: number, otherId: number) => {
    const row = await findBetween(userId, otherId);
    if (!row || row.status !== "accepted") return false;
    await run("DELETE FROM connections WHERE id = $1", [row.id]);
    return true;
}

export const listConnectionIds = (userId: number) =>
    pluck<number>(`
        SELECT CASE WHEN requester_id = $1 THEN addressee_id ELSE requester_id END FROM connections
        WHERE status = 'accepted' AND (requester_id = $1 OR addressee_id = $1)
    `, [userId]);

export const countConnections = async (userId: number) =>
    (await scalar<number>(`
        SELECT COUNT(*) FROM connections c
        JOIN users u ON u.id = CASE WHEN c.requester_id = $1 THEN c.addressee_id ELSE c.requester_id END
        WHERE c.status = 'accepted' AND (c.requester_id = $1 OR c.addressee_id = $1) AND u.status = 'active'
    `, [userId])) ?? 0;

export const countMutualConnections = async (a: number, b: number) => {
    const [mineList, theirs] = await Promise.all([listConnectionIds(a), listConnectionIds(b)]);
    const mine = new Set(mineList);
    return theirs.filter((id) => mine.has(id)).length;
}

export const listConnections = (userId: number) =>
    all<IPersonCard & { since: string }>(`
        SELECT ${PERSON_COLUMNS}, c.responded_at AS since
        FROM connections c
        JOIN users u ON u.id = CASE WHEN c.requester_id = $1 THEN c.addressee_id ELSE c.requester_id END
        LEFT JOIN profiles pr ON pr.user_id = u.id
        WHERE c.status = 'accepted' AND (c.requester_id = $1 OR c.addressee_id = $1) AND u.status = 'active'
        ORDER BY c.responded_at DESC
    `, [userId]);

export const listIncomingRequests = (userId: number) =>
    all<IPersonCard & { connectionId: number, sentAt: string }>(`
        SELECT ${PERSON_COLUMNS}, c.id AS "connectionId", c.created_at AS "sentAt"
        FROM connections c JOIN users u ON u.id = c.requester_id LEFT JOIN profiles pr ON pr.user_id = u.id
        WHERE c.addressee_id = $1 AND c.status = 'pending' AND u.status = 'active'
        ORDER BY c.created_at DESC
    `, [userId]);

export const listOutgoingRequests = (userId: number) =>
    all<IPersonCard & { connectionId: number, sentAt: string }>(`
        SELECT ${PERSON_COLUMNS}, c.id AS "connectionId", c.created_at AS "sentAt"
        FROM connections c JOIN users u ON u.id = c.addressee_id LEFT JOIN profiles pr ON pr.user_id = u.id
        WHERE c.requester_id = $1 AND c.status = 'pending'
        ORDER BY c.created_at DESC
    `, [userId]);

export const countIncomingRequests = async (userId: number) =>
    (await scalar<number>(`
        SELECT COUNT(*) FROM connections c JOIN users u ON u.id = c.requester_id
        WHERE c.addressee_id = $1 AND c.status = 'pending' AND u.status = 'active'
    `, [userId])) ?? 0;

export type Suggestion = IPersonCard & { reasons: string[], score: number };

export const suggestPeople = async (userId: number, limit = 12): Promise<Suggestion[]> => {
    const [me, candidates] = await Promise.all([
        one<{ program: string | null, grad_year: number | null }>("SELECT program, grad_year FROM profiles WHERE user_id = $1", [userId]),
        all<IPersonCard>(`
            SELECT ${PERSON_COLUMNS} FROM users u LEFT JOIN profiles pr ON pr.user_id = u.id
            WHERE u.role = 'alumni' AND u.status = 'active' AND u.id <> $1
              AND NOT EXISTS (SELECT 1 FROM connections c
                              WHERE (c.requester_id = $1 AND c.addressee_id = u.id) OR (c.addressee_id = $1 AND c.requester_id = u.id))
        `, [userId]),
    ]);
    if (candidates.length === 0) return [];

    const candidateIds = candidates.map((c) => c.id);
    const [myConnList, mySkillList, myInterestList, connRows, skillRows, interestRows] = await Promise.all([
        listConnectionIds(userId),
        pluck<number>("SELECT skill_id FROM user_skills WHERE user_id = $1", [userId]),
        pluck<string>("SELECT career_area FROM career_interests WHERE user_id = $1", [userId]),
        all<{ userId: number, otherId: number }>(`
            SELECT uid AS "userId",
                   CASE WHEN c.requester_id = uid THEN c.addressee_id ELSE c.requester_id END AS "otherId"
            FROM unnest($1::int[]) AS uid
            JOIN connections c ON c.status = 'accepted' AND (c.requester_id = uid OR c.addressee_id = uid)
        `, [candidateIds]),
        all<{ userId: number, skillId: number }>(
            'SELECT user_id AS "userId", skill_id AS "skillId" FROM user_skills WHERE user_id = ANY($1::int[])',
            [candidateIds],
        ),
        all<{ userId: number, area: string }>(
            'SELECT user_id AS "userId", career_area AS area FROM career_interests WHERE user_id = ANY($1::int[])',
            [candidateIds],
        ),
    ]);

    const myConnections = new Set(myConnList);
    const mySkills = new Set(mySkillList);
    const myInterests = new Set(myInterestList);

    const candidateConnections = new Map<number, number[]>();
    for (const row of connRows) {
        const list = candidateConnections.get(row.userId);
        if (list) list.push(row.otherId);
        else candidateConnections.set(row.userId, [row.otherId]);
    }

    const candidateSkills = new Map<number, number[]>();
    for (const row of skillRows) {
        const list = candidateSkills.get(row.userId);
        if (list) list.push(row.skillId);
        else candidateSkills.set(row.userId, [row.skillId]);
    }

    const candidateInterests = new Map<number, string[]>();
    for (const row of interestRows) {
        const list = candidateInterests.get(row.userId);
        if (list) list.push(row.area);
        else candidateInterests.set(row.userId, [row.area]);
    }

    return candidates.map((person) => {
        const reasons: string[] = [];
        let score = 0;
        const mutual = (candidateConnections.get(person.id) ?? []).filter((id) => myConnections.has(id)).length;
        if (mutual) { score += 2 * mutual; reasons.push(`${mutual} mutual connection${mutual === 1 ? "" : "s"}`); }
        if (me?.program && person.program === me.program) { score += 3; reasons.push(`Also ${person.program}`); }
        if (me?.grad_year && person.gradYear) {
            if (person.gradYear === me.grad_year) { score += 3; reasons.push(`Same batch (${person.gradYear})`); }
            else if (Math.abs(person.gradYear - me.grad_year) === 1) { score += 1; reasons.push(`Batch ${person.gradYear}`); }
        }
        const sharedSkills = (candidateSkills.get(person.id) ?? []).filter((id) => mySkills.has(id)).length;
        if (sharedSkills) { score += Math.min(3, sharedSkills); reasons.push(`${sharedSkills} shared skill${sharedSkills === 1 ? "" : "s"}`); }
        const sharedInterests = (candidateInterests.get(person.id) ?? []).filter((area) => myInterests.has(area));
        if (sharedInterests.length) { score += 1; reasons.push("Similar career goals"); }
        return { ...person, reasons, score };
    }).sort((a, b) => b.score - a.score || a.lastName.localeCompare(b.lastName)).slice(0, limit);
}
