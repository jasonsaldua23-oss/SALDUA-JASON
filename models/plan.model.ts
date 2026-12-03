import { all, isUniqueViolation, one, run, scalar, tx } from "@/lib/db";
import type { MatchItem } from "@/lib/matching";
import { itemsFromGaps, type PlanItemKind, type PlanStatus } from "@/lib/planner";
import { manilaToday } from "@/lib/personal";
import { nowIso } from "@/lib/time";

// ---------- resources ----------

export interface IResource {
    id: number,
    kind: PlanItemKind,
    skillId: number | null,
    credentialId: number | null,
    target: string,
    title: string,
    provider: string,
    format: string,
    cost: string,
    url: string,
    hours: number | null,
    reviewed: boolean,
}

const SELECT_RESOURCES = `
    SELECT r.id, r.kind, r.skill_id AS "skillId", r.credential_id AS "credentialId", COALESCE(s.name, c.name, '') AS target,
           r.title, r.provider, r.format, r.cost, r.url, r.hours, r.reviewed
    FROM resources r LEFT JOIN skills s ON s.id = r.skill_id LEFT JOIN credentials c ON c.id = r.credential_id`;

const toResource = (row: IResource & { reviewed: unknown }): IResource => ({ ...row, reviewed: !!row.reviewed });

export const listResources = async () =>
    (await all<IResource>(`${SELECT_RESOURCES} ORDER BY r.kind, target, r.title`)).map(toResource);

export const getResource = async (id: number) => {
    const row = await one<IResource>(`${SELECT_RESOURCES} WHERE r.id = $1`, [id]);
    return row ? toResource(row) : undefined;
}

export const reviewedResourceFinder = async () => {
    const reviewed = (await all<IResource>(`${SELECT_RESOURCES} WHERE r.reviewed = 1 ORDER BY r.id`)).map(toResource);
    return (gap: Pick<MatchItem, "kind" | "refId">) => reviewed.find((resource) =>
        gap.kind === "skill" ? resource.kind === "skill" && resource.skillId === gap.refId
            : gap.kind === "credential" ? resource.kind === "credential" && resource.credentialId === gap.refId
                : gap.kind === "experience" && resource.kind === "experience");
}

export type ResourceInput = Omit<IResource, "id" | "target">;
export type SaveResourceResult =
    | { ok: true, id: number }
    | { ok: false, reason: "invalid_target" | "duplicate" | "not_found" };

export const saveResource = async (input: ResourceInput, id?: number): Promise<SaveResourceResult> => {
    if (input.kind === "skill" && (!input.skillId || !(await one("SELECT 1 FROM skills WHERE id = $1", [input.skillId])))) {
        return { ok: false, reason: "invalid_target" };
    }
    if (input.kind === "credential" && (!input.credentialId || !(await one("SELECT 1 FROM credentials WHERE id = $1", [input.credentialId])))) {
        return { ok: false, reason: "invalid_target" };
    }
    const reviewed = input.reviewed ? 1 : 0;
    try {
        if (id === undefined) {
            const createdId = (await scalar<number>(`
                INSERT INTO resources (kind, skill_id, credential_id, title, provider, format, cost, url, hours, reviewed)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
                RETURNING id
            `, [input.kind, input.skillId, input.credentialId, input.title, input.provider, input.format, input.cost, input.url, input.hours, reviewed]))!;
            return { ok: true, id: createdId };
        }
        const changed = (await run(`
            UPDATE resources SET kind = $1, skill_id = $2, credential_id = $3, title = $4, provider = $5, format = $6,
                   cost = $7, url = $8, hours = $9, reviewed = $10, updated_at = $11
            WHERE id = $12
        `, [input.kind, input.skillId, input.credentialId, input.title, input.provider, input.format, input.cost, input.url, input.hours, reviewed, nowIso(), id])).changes;
        return changed > 0 ? { ok: true, id } : { ok: false, reason: "not_found" };
    } catch (error) {
        if (isUniqueViolation(error)) return { ok: false, reason: "duplicate" };
        throw error;
    }
}

export const deleteResource = async (id: number) => (await run("DELETE FROM resources WHERE id = $1", [id])).changes > 0;

// ---------- plans ----------

export interface IPlanItem {
    id: number,
    position: number,
    kind: PlanItemKind,
    skillId: number | null,
    credentialId: number | null,
    careerArea: string | null,
    label: string,
    tag: string,
    have: number,
    need: number,
    hours: number | null,
    weeks: number,
    status: PlanStatus,
    doneAt: string | null,
    resource: IResource | null,
}

export interface IPlan {
    id: number,
    userId: number,
    jobId: number | null,
    title: string,
    weeklyHours: number,
    startedOn: string,
    createdAt: string,
    items: IPlanItem[],
}

type PlanRow = { id: number, user_id: number, job_id: number | null, title: string, weekly_hours: number, started_on: string, created_at: string };
type ItemRow = {
    id: number, plan_id: number, position: number, kind: PlanItemKind, skill_id: number | null, credential_id: number | null, career_area: string | null,
    label: string, tag: string, have: number, need: number, resource_id: number | null, hours: number | null, weeks: number, status: PlanStatus, done_at: string | null,
};

const hydratePlans = async (rows: PlanRow[]): Promise<IPlan[]> => {
    if (rows.length === 0) return [];
    const items = await all<ItemRow>(
        "SELECT * FROM plan_items WHERE plan_id = ANY($1::int[]) ORDER BY position",
        [rows.map((row) => row.id)],
    );
    const resourceIds = Array.from(new Set(items.map((item) => item.resource_id).filter((id): id is number => id !== null)));
    const resourceRows = resourceIds.length ? await all<IResource>(`${SELECT_RESOURCES} WHERE r.id = ANY($1::int[])`, [resourceIds]) : [];
    const resources = new Map(resourceRows.map((row) => [row.id, toResource(row)]));

    return rows.map((row) => ({
        id: row.id, userId: row.user_id, jobId: row.job_id, title: row.title, weeklyHours: row.weekly_hours, startedOn: row.started_on, createdAt: row.created_at,
        items: items.filter((item) => item.plan_id === row.id).map((item) => ({
            id: item.id, position: item.position, kind: item.kind, skillId: item.skill_id, credentialId: item.credential_id, careerArea: item.career_area,
            label: item.label, tag: item.tag, have: item.have, need: item.need, hours: item.hours, weeks: item.weeks, status: item.status, doneAt: item.done_at,
            resource: item.resource_id !== null ? resources.get(item.resource_id) ?? null : null,
        })),
    }));
}

export const getPlan = async (id: number) => (await hydratePlans(await all<PlanRow>("SELECT * FROM plans WHERE id = $1", [id])))[0];

export const listPlans = async (userId: number) =>
    hydratePlans(await all<PlanRow>("SELECT * FROM plans WHERE user_id = $1 ORDER BY updated_at DESC", [userId]));

export const findPlanForJob = (userId: number, jobId: number) =>
    scalar<number>("SELECT id FROM plans WHERE user_id = $1 AND job_id = $2", [userId, jobId]);

export const createPlan = (userId: number, job: { id: number, title: string, orgName: string }, gaps: MatchItem[], weeklyHours: number) =>
    tx(async () => {
        const existing = await findPlanForJob(userId, job.id);
        if (existing) return existing;
        let planId: number;
        try {
            planId = (await tx(() => scalar<number>(
                "INSERT INTO plans (user_id, job_id, title, weekly_hours, started_on) VALUES ($1, $2, $3, $4, $5) RETURNING id",
                [userId, job.id, `${job.title} · ${job.orgName}`, weeklyHours, manilaToday()],
            )))!;
        } catch (error) {
            if (isUniqueViolation(error)) {
                const raced = await findPlanForJob(userId, job.id);
                if (raced) return raced;
            }
            throw error;
        }
        const finder = await reviewedResourceFinder();
        for (const item of itemsFromGaps(gaps, finder)) {
            await run(`
                INSERT INTO plan_items (plan_id, position, kind, skill_id, credential_id, career_area, label, tag, have, need, resource_id, hours, weeks)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
            `, [
                planId, item.position, item.kind,
                item.kind === "skill" ? item.refId : null,
                item.kind === "credential" ? item.refId : null,
                item.careerArea, item.label, item.tag, item.have, item.need, item.resourceId, item.hours, item.weeks,
            ]);
        }
        return planId;
    });

const touch = (planId: number) => run("UPDATE plans SET updated_at = $1 WHERE id = $2", [nowIso(), planId]);

export const setPlanItemStatus = (itemId: number, userId: number, status: PlanStatus) =>
    tx(async () => {
        const planId = await scalar<number>(
            "SELECT pi.plan_id FROM plan_items pi JOIN plans p ON p.id = pi.plan_id WHERE pi.id = $1 AND p.user_id = $2",
            [itemId, userId],
        );
        if (!planId) return false;
        await run("UPDATE plan_items SET status = $1, done_at = $2 WHERE id = $3", [status, status === "done" ? nowIso() : null, itemId]);
        await touch(planId);
        return true;
    });

export const setPlanWeeklyHours = async (planId: number, userId: number, weeklyHours: number) =>
    (await run("UPDATE plans SET weekly_hours = $1, updated_at = $2 WHERE id = $3 AND user_id = $4", [weeklyHours, nowIso(), planId, userId])).changes > 0;

export const deletePlan = async (planId: number, userId: number) =>
    (await run("DELETE FROM plans WHERE id = $1 AND user_id = $2", [planId, userId])).changes > 0;

export const findPlanItem = async (itemId: number) => {
    const row = await one<ItemRow & { user_id: number }>(
        "SELECT pi.*, p.user_id FROM plan_items pi JOIN plans p ON p.id = pi.plan_id WHERE pi.id = $1",
        [itemId],
    );
    return row && { id: row.id, planId: row.plan_id, userId: row.user_id, kind: row.kind, skillId: row.skill_id, credentialId: row.credential_id, need: row.need, status: row.status };
}

export const addPlanItemToProfile = async (itemId: number, userId: number) => {
    const item = await findPlanItem(itemId);
    if (!item || item.userId !== userId || item.status !== "done") return false;
    if (item.kind === "skill" && item.skillId) {
        await run(`
            INSERT INTO user_skills (user_id, skill_id, level) VALUES ($1, $2, $3)
            ON CONFLICT(user_id, skill_id) DO UPDATE SET level = GREATEST(user_skills.level, excluded.level)
        `, [userId, item.skillId, Math.min(3, Math.max(1, Math.round(item.need)))]);
        return true;
    }
    if (item.kind === "credential" && item.credentialId) {
        await tx(async () => {
            await run("INSERT INTO certifications (user_id, credential_id) VALUES ($1, $2) ON CONFLICT (user_id, credential_id) DO NOTHING", [userId, item.credentialId]);
            await run("UPDATE profiles SET no_certifications = 0 WHERE user_id = $1", [userId]);
        });
        return true;
    }
    return false;
}

export const planStats = async () =>
    (await one<{ people: number, plans: number, done: number | null, planned: number | null }>(`
        SELECT COUNT(DISTINCT p.user_id) AS people, COUNT(DISTINCT p.id) AS plans,
               COUNT(pi.id) FILTER (WHERE pi.status = 'done') AS done,
               COUNT(pi.id) FILTER (WHERE pi.status <> 'skipped') AS planned
        FROM plans p LEFT JOIN plan_items pi ON pi.plan_id = p.id
    `)) ?? { people: 0, plans: 0, done: 0, planned: 0 };
