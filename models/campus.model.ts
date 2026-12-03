import { all, one, pluck, run, scalar, tx } from "@/lib/db";
import type { Role } from "@/lib/constants";
import { manilaToday } from "@/lib/personal";
import { nowIso } from "@/lib/time";
import { employmentStatusOf, type TracerAnswers } from "@/lib/tracer";

// ---------- tracer survey ----------

export type TracerResponse = { answers: TracerAnswers, employmentStatus: string, submittedAt: string, updatedAt: string };

export const getTracerResponse = async (userId: number) => {
    const row = await one<{ answers: string, employment_status: string, submitted_at: string, updated_at: string }>(
        "SELECT answers, employment_status, submitted_at, updated_at FROM tracer_responses WHERE user_id = $1",
        [userId],
    );
    return row && { answers: JSON.parse(row.answers) as TracerAnswers, employmentStatus: row.employment_status, submittedAt: row.submitted_at, updatedAt: row.updated_at } satisfies TracerResponse;
}

export const saveTracerResponse = async (userId: number, answers: TracerAnswers) => {
    const status = employmentStatusOf(answers), now = nowIso();
    await tx(async () => {
        await run(`
            INSERT INTO tracer_responses (user_id, answers, employment_status, submitted_at, updated_at)
            VALUES ($1, $2, $3, $4, $5)
            ON CONFLICT(user_id) DO UPDATE SET answers = excluded.answers, employment_status = excluded.employment_status, updated_at = excluded.updated_at
        `, [userId, JSON.stringify(answers), status, now, now]);
        await run("UPDATE profiles SET employment_status = $1, updated_at = $2 WHERE user_id = $3", [status, now, userId]);
    });
    return status;
}

export const listTracerResponses = async (filters: { gradYear?: number, program?: string } = {}) => {
    const where = ["u.role = 'alumni'", "u.status = 'active'"];
    const params: (string | number)[] = [];
    const p = (v: string | number) => { params.push(v); return `$${params.length}`; };
    if (filters.gradYear) where.push(`pr.grad_year = ${p(filters.gradYear)}`);
    if (filters.program) where.push(`pr.program = ${p(filters.program)}`);
    return (await all<{ answers: string, gradYear: number, program: string }>(`
        SELECT t.answers, pr.grad_year AS "gradYear", pr.program FROM tracer_responses t
        JOIN users u ON u.id = t.user_id JOIN profiles pr ON pr.user_id = u.id
        WHERE ${where.join(" AND ")}
    `, params)).map((row) => ({ gradYear: row.gradYear, program: row.program, answers: JSON.parse(row.answers) as TracerAnswers }));
}

export const tracerCoverage = async (filters: { gradYear?: number, program?: string } = {}) => {
    const where = ["u.role = 'alumni'", "u.status = 'active'"];
    const params: (string | number)[] = [];
    const p = (v: string | number) => { params.push(v); return `$${params.length}`; };
    if (filters.gradYear) where.push(`pr.grad_year = ${p(filters.gradYear)}`);
    if (filters.program) where.push(`pr.program = ${p(filters.program)}`);
    return (await one<{ alumni: number, responded: number }>(`
        SELECT COUNT(*) AS alumni, COUNT(t.user_id) AS responded
        FROM users u JOIN profiles pr ON pr.user_id = u.id LEFT JOIN tracer_responses t ON t.user_id = u.id
        WHERE ${where.join(" AND ")}
    `, params)) ?? { alumni: 0, responded: 0 };
}

// ---------- announcements and events ----------

export type Audience = "all" | "alumni" | "employer";
export const AUDIENCES: Record<Audience, string> = { all: "Everyone", alumni: "Alumni", employer: "Employers" };

export interface IAnnouncement { id: number, title: string, body: string, audience: Audience, linkUrl: string, showUntil: string | null, createdAt: string }
export interface IEvent {
    id: number, title: string, description: string, startsAt: string, endsAt: string | null, location: string, linkUrl: string, audience: Audience,
    capacity: number | null, createdAt: string,
}

const today = () => manilaToday();
export type Reader = Role | "guest";

const ANNOUNCEMENT_COLUMNS = 'id, title, body, audience, link_url AS "linkUrl", show_until AS "showUntil", created_at AS "createdAt"';
const EVENT_COLUMNS = 'id, title, description, starts_at AS "startsAt", ends_at AS "endsAt", location, link_url AS "linkUrl", audience, capacity, created_at AS "createdAt"';

export const listCurrentAnnouncements = (role: Reader, limit = 20) => {
    if (role === "admin") {
        return all<IAnnouncement>(`
            SELECT ${ANNOUNCEMENT_COLUMNS} FROM announcements
            WHERE (show_until IS NULL OR show_until >= $1)
            ORDER BY created_at DESC, id DESC LIMIT $2
        `, [today(), limit]);
    }
    return all<IAnnouncement>(`
        SELECT ${ANNOUNCEMENT_COLUMNS} FROM announcements
        WHERE (show_until IS NULL OR show_until >= $1) AND audience IN ('all', $2)
        ORDER BY created_at DESC, id DESC LIMIT $3
    `, [today(), role, limit]);
}

export const listAllAnnouncements = () =>
    all<IAnnouncement>(`SELECT ${ANNOUNCEMENT_COLUMNS} FROM announcements ORDER BY created_at DESC, id DESC`);

export const getAnnouncement = (id: number) =>
    one<IAnnouncement>(`SELECT ${ANNOUNCEMENT_COLUMNS} FROM announcements WHERE id = $1`, [id]);

export type AnnouncementInput = Omit<IAnnouncement, "id" | "createdAt">;

export const saveAnnouncement = async (authorId: number, input: AnnouncementInput, id?: number) => {
    if (id === undefined) {
        return (await scalar<number>(`
            INSERT INTO announcements (author_id, title, body, audience, link_url, show_until)
            VALUES ($1, $2, $3, $4, $5, $6) RETURNING id
        `, [authorId, input.title, input.body, input.audience, input.linkUrl, input.showUntil]))!;
    }
    await run(`
        UPDATE announcements SET title = $1, body = $2, audience = $3, link_url = $4, show_until = $5, updated_at = $6 WHERE id = $7
    `, [input.title, input.body, input.audience, input.linkUrl, input.showUntil, nowIso(), id]);
    return id;
}

export const deleteAnnouncement = async (id: number) => (await run("DELETE FROM announcements WHERE id = $1", [id])).changes > 0;

export const listUpcomingEvents = (role: Reader, limit = 50) => {
    if (role === "admin") {
        return all<IEvent>(`SELECT ${EVENT_COLUMNS} FROM events WHERE COALESCE(ends_at, starts_at) >= $1 ORDER BY starts_at LIMIT $2`, [nowIso(), limit]);
    }
    return all<IEvent>(`SELECT ${EVENT_COLUMNS} FROM events WHERE COALESCE(ends_at, starts_at) >= $1 AND audience IN ('all', $2) ORDER BY starts_at LIMIT $3`, [nowIso(), role, limit]);
}

export const listPastEvents = (role: Reader, limit = 20) => {
    if (role === "admin") {
        return all<IEvent>(`SELECT ${EVENT_COLUMNS} FROM events WHERE COALESCE(ends_at, starts_at) < $1 ORDER BY starts_at DESC LIMIT $2`, [nowIso(), limit]);
    }
    return all<IEvent>(`SELECT ${EVENT_COLUMNS} FROM events WHERE COALESCE(ends_at, starts_at) < $1 AND audience IN ('all', $2) ORDER BY starts_at DESC LIMIT $3`, [nowIso(), role, limit]);
}

export const listAllEvents = () => all<IEvent>(`SELECT ${EVENT_COLUMNS} FROM events ORDER BY starts_at DESC`);

export const getEvent = (id: number) => one<IEvent>(`SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1`, [id]);

export type EventInput = Omit<IEvent, "id" | "createdAt" | "capacity"> & { capacity?: number | null };

export const saveEvent = async (authorId: number, input: EventInput, id?: number) => {
    const capacity = input.capacity ?? null;
    if (id === undefined) {
        return (await scalar<number>(`
            INSERT INTO events (author_id, title, description, starts_at, ends_at, location, link_url, audience, capacity)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id
        `, [authorId, input.title, input.description, input.startsAt, input.endsAt, input.location, input.linkUrl, input.audience, capacity]))!;
    }
    await run(`
        UPDATE events SET title = $1, description = $2, starts_at = $3, ends_at = $4, location = $5,
               link_url = $6, audience = $7, capacity = $8, updated_at = $9 WHERE id = $10
    `, [input.title, input.description, input.startsAt, input.endsAt, input.location, input.linkUrl, input.audience, capacity, nowIso(), id]);
    return id;
}

export const deleteEvent = async (id: number) => (await run("DELETE FROM events WHERE id = $1", [id])).changes > 0;

export const canSeeEvent = (event: Pick<IEvent, "audience">, reader: Reader) =>
    reader === "admin" || event.audience === "all" || event.audience === reader;

// ---------- RSVPs ----------

export type RsvpStatus = "going" | "interested";
export type RsvpCounts = { going: number, interested: number };

export const rsvpCounts = async (eventIds: number[]) => {
    const counts = new Map<number, RsvpCounts>(eventIds.map((id) => [id, { going: 0, interested: 0 }]));
    if (eventIds.length === 0) return counts;
    const rows = await all<{ eventId: number, status: RsvpStatus, n: number }>(`
        SELECT r.event_id AS "eventId", r.status, COUNT(*) AS n FROM event_rsvps r JOIN users u ON u.id = r.user_id
        WHERE r.event_id = ANY($1::int[]) AND u.status = 'active' GROUP BY r.event_id, r.status
    `, [eventIds]);
    for (const row of rows) counts.get(row.eventId)![row.status] = row.n;
    return counts;
}

export const myRsvps = async (userId: number, eventIds: number[]) => {
    if (eventIds.length === 0) return new Map<number, RsvpStatus>();
    const rows = await all<{ eventId: number, status: RsvpStatus }>(
        'SELECT event_id AS "eventId", status FROM event_rsvps WHERE user_id = $1 AND event_id = ANY($2::int[])',
        [userId, eventIds],
    );
    return new Map(rows.map((row) => [row.eventId, row.status]));
}

export type SetRsvpResult = "saved" | "full";

export const setRsvp = (eventId: number, userId: number, status: RsvpStatus | null): Promise<SetRsvpResult> =>
    tx(async (): Promise<SetRsvpResult> => {
        if (status === null) {
            await run("DELETE FROM event_rsvps WHERE event_id = $1 AND user_id = $2", [eventId, userId]);
            return "saved";
        }
        if (status === "going") {
            const event = await one<{ capacity: number | null }>("SELECT capacity FROM events WHERE id = $1 FOR UPDATE", [eventId]);
            const current = await scalar<RsvpStatus>("SELECT status FROM event_rsvps WHERE event_id = $1 AND user_id = $2", [eventId, userId]);
            if (event?.capacity && current !== "going" && (await rsvpCounts([eventId])).get(eventId)!.going >= event.capacity) return "full";
        }
        const now = nowIso();
        await run(`
            INSERT INTO event_rsvps (event_id, user_id, status, created_at, updated_at) VALUES ($1, $2, $3, $4, $5)
            ON CONFLICT(event_id, user_id) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at
        `, [eventId, userId, status, now, now]);
        return "saved";
    });

export type Attendee = {
    userId: number, firstName: string, lastName: string, email: string, role: Role, status: RsvpStatus, respondedAt: string,
    program: string | null, gradYear: number | null, orgName: string | null,
};

export const listAttendees = (eventId: number) =>
    all<Attendee>(`
        SELECT u.id AS "userId", u.first_name AS "firstName", u.last_name AS "lastName", u.email, u.role, r.status, r.updated_at AS "respondedAt",
               pr.program, pr.grad_year AS "gradYear", ep.org_name AS "orgName"
        FROM event_rsvps r JOIN users u ON u.id = r.user_id
        LEFT JOIN profiles pr ON pr.user_id = u.id LEFT JOIN employer_profiles ep ON ep.user_id = u.id
        WHERE r.event_id = $1 AND u.status = 'active'
        ORDER BY (r.status = 'going') DESC, u.last_name, u.first_name
    `, [eventId]);

export const listRsvpUserIds = (eventId: number) =>
    pluck<number>("SELECT user_id FROM event_rsvps WHERE event_id = $1", [eventId]);
