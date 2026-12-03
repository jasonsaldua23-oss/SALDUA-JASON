import { all, run } from "@/lib/db";
import type { EMPLOYMENT_TYPES } from "@/lib/constants";

export interface IExperience {
    id: number,
    title: string,
    company: string,
    careerArea: string,
    employmentType: (typeof EMPLOYMENT_TYPES)[number],
    location: string,
    startMonth: string,
    endMonth: string | null,     // null while it is the current job
    description: string,
}

type ExperienceInput = Omit<IExperience, "id">;

// current jobs first, then most recent
export const listExperience = (userId: number) =>
    all<IExperience>(`
        SELECT id, title, company, career_area AS "careerArea", employment_type AS "employmentType", location,
               start_month AS "startMonth", end_month AS "endMonth", description
        FROM experience WHERE user_id = $1
        ORDER BY (end_month IS NOT NULL), COALESCE(end_month, '9999-99') DESC, start_month DESC, id DESC
    `, [userId]);

export const listExperienceByUsers = async (userIds: number[]): Promise<Map<number, IExperience[]>> => {
    const byUser = new Map<number, IExperience[]>();
    const unique = Array.from(new Set(userIds));
    if (unique.length === 0) return byUser;
    const rows = await all<IExperience & { userId: number }>(`
        SELECT user_id AS "userId", id, title, company, career_area AS "careerArea", employment_type AS "employmentType", location,
               start_month AS "startMonth", end_month AS "endMonth", description
        FROM experience WHERE user_id = ANY($1::int[])
        ORDER BY (end_month IS NOT NULL), COALESCE(end_month, '9999-99') DESC, start_month DESC, id DESC
    `, [unique]);
    for (const { userId, ...exp } of rows) {
        const list = byUser.get(userId);
        if (list) list.push(exp);
        else byUser.set(userId, [exp]);
    }
    return byUser;
}

// adds a new entry, or updates one the person owns; returns false when the entry is not theirs
export const saveExperience = async (userId: number, input: ExperienceInput, id?: number) => {
    if (id === undefined) {
        await run(`
            INSERT INTO experience (user_id, title, company, career_area, employment_type, location, start_month, end_month, description)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        `, [userId, input.title, input.company, input.careerArea, input.employmentType, input.location, input.startMonth, input.endMonth, input.description]);
        return true;
    }
    return (await run(`
        UPDATE experience SET title = $1, company = $2, career_area = $3, employment_type = $4,
               location = $5, start_month = $6, end_month = $7, description = $8
        WHERE id = $9 AND user_id = $10
    `, [input.title, input.company, input.careerArea, input.employmentType, input.location, input.startMonth, input.endMonth, input.description, id, userId])).changes > 0;
}

export const deleteExperience = async (userId: number, id: number) =>
    (await run("DELETE FROM experience WHERE id = $1 AND user_id = $2", [id, userId])).changes > 0;
