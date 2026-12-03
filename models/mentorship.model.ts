import { all, one, pluck, run, scalar, tx } from "@/lib/db";
import { yearsByArea } from "@/lib/matching";
import { nowIso } from "@/lib/time";
import { MENTORSHIP_STATUSES, SESSION_MODES, SESSION_STATUSES } from "@/lib/constants";
import { PERSON_COLUMNS, type IPersonCard } from "./connection.model";
import { listExperienceByUsers } from "./experience.model";

export type MentorshipStatus = keyof typeof MENTORSHIP_STATUSES;
export type SessionStatus = keyof typeof SESSION_STATUSES;
export type SessionMode = keyof typeof SESSION_MODES;

// ---------- mentor settings ----------

export interface IMentorSettings { accepting: boolean, maxMentees: number, availability: string, about: string, topics: string[] }

export const getMentorSettings = async (userId: number): Promise<IMentorSettings | undefined> => {
    const row = await one<{ accepting: number, max_mentees: number, availability: string, about: string }>(
        "SELECT accepting, max_mentees, availability, about FROM mentor_settings WHERE user_id = $1",
        [userId],
    );
    if (!row) return undefined;
    return {
        accepting: !!row.accepting, maxMentees: row.max_mentees, availability: row.availability, about: row.about,
        topics: await pluck<string>("SELECT topic FROM mentor_topics WHERE user_id = $1 ORDER BY topic", [userId]),
    };
}

export const saveMentorSettings = (userId: number, settings: IMentorSettings) =>
    tx(async () => {
        await run(`
            INSERT INTO mentor_settings (user_id, accepting, max_mentees, availability, about, updated_at)
            VALUES ($1, $2, $3, $4, $5, $6)
            ON CONFLICT(user_id) DO UPDATE SET accepting = excluded.accepting, max_mentees = excluded.max_mentees, availability = excluded.availability,
                about = excluded.about, updated_at = excluded.updated_at
        `, [userId, settings.accepting ? 1 : 0, settings.maxMentees, settings.availability, settings.about, nowIso()]);
        await run("DELETE FROM mentor_topics WHERE user_id = $1", [userId]);
        for (const topic of Array.from(new Set(settings.topics))) {
            await run("INSERT INTO mentor_topics (user_id, topic) VALUES ($1, $2) ON CONFLICT DO NOTHING", [userId, topic]);
        }
    });

export const countActiveMentees = async (mentorId: number) =>
    (await scalar<number>("SELECT COUNT(*) FROM mentorships WHERE mentor_id = $1 AND status = 'accepted'", [mentorId])) ?? 0;

export const findActiveAlumniCard = (id: number) =>
    one<IPersonCard>(`SELECT ${PERSON_COLUMNS} FROM users u LEFT JOIN profiles pr ON pr.user_id = u.id WHERE u.id = $1 AND u.role = 'alumni' AND u.status = 'active'`, [id]);

export type MentorCandidate = IPersonCard & IMentorSettings & { activeMentees: number, yearsByArea: Map<string, number> };

export const listMentorCandidates = async (excludeUserId: number): Promise<MentorCandidate[]> => {
    const rows = await all<IPersonCard & { maxMentees: number, availability: string, about: string, activeMentees: number }>(`
        SELECT ${PERSON_COLUMNS}, ms.max_mentees AS "maxMentees", ms.availability, ms.about,
               (SELECT COUNT(*) FROM mentorships m WHERE m.mentor_id = u.id AND m.status = 'accepted') AS "activeMentees"
        FROM mentor_settings ms JOIN users u ON u.id = ms.user_id LEFT JOIN profiles pr ON pr.user_id = u.id
        WHERE ms.accepting = 1 AND u.role = 'alumni' AND u.status = 'active' AND u.id <> $1
    `, [excludeUserId]);
    const available = rows.filter((row) => row.activeMentees < row.maxMentees);
    if (available.length === 0) return [];
    const ids = available.map((row) => row.id);
    const [topicRows, expByUser] = await Promise.all([
        all<{ user_id: number, topic: string }>(
            "SELECT user_id, topic FROM mentor_topics WHERE user_id = ANY($1::int[]) ORDER BY topic",
            [ids],
        ),
        listExperienceByUsers(ids),
    ]);
    const topicsByUser = new Map<number, string[]>();
    for (const row of topicRows) {
        const list = topicsByUser.get(row.user_id);
        if (list) list.push(row.topic);
        else topicsByUser.set(row.user_id, [row.topic]);
    }
    return available.map((row) => ({
        ...row,
        accepting: true,
        topics: topicsByUser.get(row.id) ?? [],
        yearsByArea: yearsByArea(expByUser.get(row.id) ?? []),
    }));
}

// ---------- mentorships ----------

export interface IMentorship {
    id: number,
    menteeId: number,
    mentorId: number,
    topic: string,
    message: string,
    status: MentorshipStatus,
    responseMessage: string,
    createdAt: string,
    respondedAt: string | null,
    endedAt: string | null,
    mentee: IPersonCard,
    mentor: IPersonCard,
}

type MentorshipRow = {
    id: number, mentee_id: number, mentor_id: number, topic: string, message: string, status: MentorshipStatus, response_message: string,
    created_at: string, responded_at: string | null, ended_at: string | null,
};

const hydrateMentorships = async (rows: MentorshipRow[]): Promise<IMentorship[]> => {
    if (rows.length === 0) return [];
    const ids = Array.from(new Set(rows.flatMap((r) => [r.mentee_id, r.mentor_id])));
    const people = new Map((await all<IPersonCard>(
        `SELECT ${PERSON_COLUMNS} FROM users u LEFT JOIN profiles pr ON pr.user_id = u.id WHERE u.id = ANY($1::int[])`,
        [ids],
    )).map((p) => [p.id, p]));
    return rows.map((row) => ({
        id: row.id, menteeId: row.mentee_id, mentorId: row.mentor_id, topic: row.topic, message: row.message, status: row.status,
        responseMessage: row.response_message, createdAt: row.created_at, respondedAt: row.responded_at, endedAt: row.ended_at,
        mentee: people.get(row.mentee_id)!, mentor: people.get(row.mentor_id)!,
    }));
}

export const getMentorship = async (id: number) => {
    const row = await one<MentorshipRow>("SELECT * FROM mentorships WHERE id = $1", [id]);
    return row ? (await hydrateMentorships([row]))[0] : undefined;
}

export const listMentorshipsFor = async (userId: number) =>
    hydrateMentorships(await all<MentorshipRow>(`
        SELECT * FROM mentorships WHERE mentee_id = $1 OR mentor_id = $1
        ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'accepted' THEN 1 ELSE 2 END, COALESCE(responded_at, created_at) DESC
    `, [userId]));

export const findOpenMentorship = (menteeId: number, mentorId: number) =>
    scalar<number>("SELECT id FROM mentorships WHERE mentee_id = $1 AND mentor_id = $2 AND status IN ('pending', 'accepted')", [menteeId, mentorId]);

export const countPendingRequests = async (menteeId: number) =>
    (await scalar<number>("SELECT COUNT(*) FROM mentorships WHERE mentee_id = $1 AND status = 'pending'", [menteeId])) ?? 0;

export const countIncomingMentorRequests = async (mentorId: number) =>
    (await scalar<number>("SELECT COUNT(*) FROM mentorships WHERE mentor_id = $1 AND status = 'pending'", [mentorId])) ?? 0;

export const createMentorship = async (menteeId: number, mentorId: number, topic: string, message: string) =>
    (await scalar<number>(
        "INSERT INTO mentorships (mentee_id, mentor_id, topic, message) VALUES ($1, $2, $3, $4) RETURNING id",
        [menteeId, mentorId, topic, message],
    ))!;

export const respondToMentorship = (id: number, mentorId: number, accept: boolean, responseMessage: string): Promise<"accepted" | "declined" | "full" | "not_found"> =>
    tx(async () => {
        // Fix: different requests share one mentor capacity, so lock the mentor before counting.
        await one("SELECT id FROM users WHERE id = $1 FOR UPDATE", [mentorId]);
        const row = await one("SELECT 1 FROM mentorships WHERE id = $1 AND mentor_id = $2 AND status = 'pending' FOR UPDATE", [id, mentorId]);
        if (!row) return "not_found" as const;
        if (accept) {
            const max = await scalar<number>("SELECT max_mentees FROM mentor_settings WHERE user_id = $1", [mentorId]);
            if (await countActiveMentees(mentorId) >= (max ?? 1)) return "full" as const;
        }
        await run("UPDATE mentorships SET status = $1, response_message = $2, responded_at = $3 WHERE id = $4", [accept ? "accepted" : "declined", responseMessage, nowIso(), id]);
        return accept ? "accepted" as const : "declined" as const;
    });

export const cancelMentorshipRequest = async (id: number, menteeId: number) =>
    (await run("UPDATE mentorships SET status = 'cancelled', ended_at = $1 WHERE id = $2 AND mentee_id = $3 AND status = 'pending'", [nowIso(), id, menteeId])).changes > 0;

export const endMentorship = (id: number, userId: number) =>
    tx(async () => {
        const now = nowIso();
        const changed = (await run(
            "UPDATE mentorships SET status = 'ended', ended_at = $1 WHERE id = $2 AND (mentee_id = $3 OR mentor_id = $3) AND status = 'accepted'",
            [now, id, userId],
        )).changes > 0;
        if (changed) {
            await run("UPDATE mentorship_sessions SET status = 'cancelled', updated_at = $1 WHERE mentorship_id = $2 AND status IN ('proposed', 'confirmed')", [now, id]);
        }
        return changed;
    });

// ---------- sessions ----------

export interface ISession {
    id: number,
    mentorshipId: number,
    proposedBy: number,
    scheduledAt: string,
    durationMinutes: number,
    mode: SessionMode,
    location: string,
    agenda: string,
    status: SessionStatus,
}

const SELECT_SESSIONS = `
    SELECT id, mentorship_id AS "mentorshipId", proposed_by AS "proposedBy", scheduled_at AS "scheduledAt", duration_minutes AS "durationMinutes",
           mode, location, agenda, status
    FROM mentorship_sessions`;

export const listSessions = (mentorshipId: number) =>
    all<ISession>(`${SELECT_SESSIONS} WHERE mentorship_id = $1 ORDER BY scheduled_at`, [mentorshipId]);

export const getSession = (id: number) => one<ISession>(`${SELECT_SESSIONS} WHERE id = $1`, [id]);

export const nextSession = (mentorshipId: number) =>
    one<ISession>(`${SELECT_SESSIONS} WHERE mentorship_id = $1 AND status IN ('proposed', 'confirmed') AND scheduled_at >= $2 ORDER BY scheduled_at LIMIT 1`, [mentorshipId, nowIso()]);

export type SessionInput = { scheduledAt: string, durationMinutes: number, mode: SessionMode, location: string, agenda: string };

export const proposeSession = async (mentorshipId: number, proposedBy: number, input: SessionInput) =>
    (await scalar<number>(`
        INSERT INTO mentorship_sessions (mentorship_id, proposed_by, scheduled_at, duration_minutes, mode, location, agenda)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING id
    `, [mentorshipId, proposedBy, input.scheduledAt, input.durationMinutes, input.mode, input.location, input.agenda]))!;

export const setSessionStatus = async (id: number, status: SessionStatus) =>
    (await run("UPDATE mentorship_sessions SET status = $1, updated_at = $2 WHERE id = $3", [status, nowIso(), id])).changes > 0;

export const mentorshipStats = async () =>
    (await one<{ mentors: number, active: number, pending: number, sessionsDone: number }>(`
        SELECT (SELECT COUNT(*) FROM mentor_settings WHERE accepting = 1) AS mentors,
               (SELECT COUNT(*) FROM mentorships WHERE status = 'accepted') AS active,
               (SELECT COUNT(*) FROM mentorships WHERE status = 'pending') AS pending,
               (SELECT COUNT(*) FROM mentorship_sessions WHERE status = 'done') AS "sessionsDone"
    `))!;
