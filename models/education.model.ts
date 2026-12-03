import { all, run } from "@/lib/db";

export interface IEducation {
    id: number,
    school: string,
    degree: string,
    field: string,
    startYear: number | null,
    endYear: number | null,
    description: string,
}

type EducationInput = Omit<IEducation, "id">;

export const listEducation = (userId: number) =>
    all<IEducation>(`
        SELECT id, school, degree, field, start_year AS "startYear", end_year AS "endYear", description
        FROM education WHERE user_id = $1
        ORDER BY COALESCE(end_year, 9999) DESC, start_year DESC NULLS LAST, id DESC
    `, [userId]);

export const saveEducation = async (userId: number, input: EducationInput, id?: number) => {
    if (id === undefined) {
        await run(`
            INSERT INTO education (user_id, school, degree, field, start_year, end_year, description)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
        `, [userId, input.school, input.degree, input.field, input.startYear, input.endYear, input.description]);
        return true;
    }
    return (await run(`
        UPDATE education SET school = $1, degree = $2, field = $3, start_year = $4,
               end_year = $5, description = $6
        WHERE id = $7 AND user_id = $8
    `, [input.school, input.degree, input.field, input.startYear, input.endYear, input.description, id, userId])).changes > 0;
}

export const deleteEducation = async (userId: number, id: number) =>
    (await run("DELETE FROM education WHERE id = $1 AND user_id = $2", [id, userId])).changes > 0;
