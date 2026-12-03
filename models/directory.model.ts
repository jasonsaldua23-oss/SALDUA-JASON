import { all, pluck, scalar } from "@/lib/db";
import { containsPattern } from "@/lib/sql";
import { PERSON_COLUMNS, type IPersonCard } from "./connection.model";

export const DIRECTORY_PAGE_SIZE = 20;

export type DirectoryFilters = {
    q?: string,
    gradYear?: number,
    program?: string,
    area?: string,          // career area of their work history or interests
    company?: string,       // any employer in their work history
    location?: string,
    page?: number,
};

export type DirectoryPerson = IPersonCard & { location: string, currentJob: string | null };

// verified alumni matching every filter given, sorted by name
export const searchAlumni = async (filters: DirectoryFilters) => {
    const where = ["u.role = 'alumni'", "u.status = 'active'"];
    const params: (string | number)[] = [];
    const p = (value: string | number) => { params.push(value); return `$${params.length}`; };

    if (filters.q) {
        const q1 = p(containsPattern(filters.q));
        const q2 = p(containsPattern(filters.q));
        where.push(`((u.first_name || ' ' || u.last_name) ILIKE ${q1} ESCAPE '\\' OR pr.headline ILIKE ${q2} ESCAPE '\\')`);
    }
    if (filters.gradYear) where.push(`pr.grad_year = ${p(filters.gradYear)}`);
    if (filters.program) where.push(`pr.program = ${p(filters.program)}`);
    if (filters.area) {
        const a1 = p(filters.area);
        const a2 = p(filters.area);
        where.push(`(EXISTS (SELECT 1 FROM experience e WHERE e.user_id = u.id AND e.career_area = ${a1})
                     OR EXISTS (SELECT 1 FROM career_interests ci WHERE ci.user_id = u.id AND ci.career_area = ${a2}))`);
    }
    if (filters.company) {
        where.push(`EXISTS (SELECT 1 FROM experience e WHERE e.user_id = u.id AND e.company ILIKE ${p(containsPattern(filters.company))} ESCAPE '\\')`);
    }
    if (filters.location) where.push(`pr.location ILIKE ${p(containsPattern(filters.location))} ESCAPE '\\'`);

    const from = `FROM users u LEFT JOIN profiles pr ON pr.user_id = u.id WHERE ${where.join(" AND ")}`;
    const total = (await scalar<number>(`SELECT COUNT(*) ${from}`, params)) ?? 0;
    const page = Math.max(1, filters.page ?? 1);
    const limitParam = `$${params.length + 1}`;
    const offsetParam = `$${params.length + 2}`;
    const people = await all<DirectoryPerson>(`
        SELECT ${PERSON_COLUMNS}, COALESCE(pr.location, '') AS location,
               (SELECT e.title || ' at ' || e.company FROM experience e WHERE e.user_id = u.id AND e.end_month IS NULL
                ORDER BY e.start_month DESC LIMIT 1) AS "currentJob"
        ${from}
        ORDER BY u.last_name, u.first_name
        LIMIT ${limitParam} OFFSET ${offsetParam}
    `, [...params, DIRECTORY_PAGE_SIZE, (page - 1) * DIRECTORY_PAGE_SIZE]);

    return { people, total, page, pageCount: Math.max(1, Math.ceil(total / DIRECTORY_PAGE_SIZE)) };
}

// batches that have verified alumni, newest first (for the filter)
export const directoryBatches = () =>
    pluck<number>(`
        SELECT DISTINCT pr.grad_year FROM profiles pr JOIN users u ON u.id = pr.user_id
        WHERE u.role = 'alumni' AND u.status = 'active' AND pr.grad_year IS NOT NULL
        ORDER BY pr.grad_year DESC
    `);

// degree programs that have verified alumni, A to Z (for the filters)
export const directoryPrograms = () =>
    pluck<string>(`
        SELECT DISTINCT pr.program FROM profiles pr JOIN users u ON u.id = pr.user_id
        WHERE u.role = 'alumni' AND u.status = 'active' AND pr.program IS NOT NULL
        ORDER BY pr.program
    `);
