import { all, run } from "@/lib/db";

export interface IProject {
    id: number,
    title: string,
    description: string,
    url: string,
    startMonth: string | null,
    endMonth: string | null,
}

type ProjectInput = Omit<IProject, "id">;

export const listProjects = (userId: number) =>
    all<IProject>(`
        SELECT id, title, description, url, start_month AS "startMonth", end_month AS "endMonth"
        FROM projects WHERE user_id = $1
        ORDER BY COALESCE(end_month, start_month, '0000') DESC, id DESC
    `, [userId]);

export const saveProject = async (userId: number, input: ProjectInput, id?: number) => {
    if (id === undefined) {
        await run(`
            INSERT INTO projects (user_id, title, description, url, start_month, end_month)
            VALUES ($1, $2, $3, $4, $5, $6)
        `, [userId, input.title, input.description, input.url, input.startMonth, input.endMonth]);
        return true;
    }
    return (await run(`
        UPDATE projects SET title = $1, description = $2, url = $3, start_month = $4, end_month = $5
        WHERE id = $6 AND user_id = $7
    `, [input.title, input.description, input.url, input.startMonth, input.endMonth, id, userId])).changes > 0;
}

export const deleteProject = async (userId: number, id: number) =>
    (await run("DELETE FROM projects WHERE id = $1 AND user_id = $2", [id, userId])).changes > 0;
