// What the graduate outcome reports read. Only counts leave lib/outcomes.ts: no names, emails or ID numbers.
import { all, pluck, scalar } from "@/lib/db";
import { APPLICATION_STATUSES } from "@/lib/constants";

export type GraduateRow = { id: number, program: string | null, gradYear: number | null, employmentStatus: string | null };

// verified graduates, optionally of one degree program
export const listVerifiedGraduates = (program?: string) =>
    all<GraduateRow>(`
        SELECT u.id, pr.program, pr.grad_year AS "gradYear", pr.employment_status AS "employmentStatus"
        FROM users u JOIN profiles pr ON pr.user_id = u.id
        WHERE u.role = 'alumni' AND u.status = 'active' ${program ? "AND pr.program = $1" : ""}
        ORDER BY u.id
    `, program ? [program] : []);

// development plans of verified graduates
export const planActivity = async () => {
    const [graduates, stepRows] = await Promise.all([
        scalar<number>("SELECT COUNT(DISTINCT p.user_id) FROM plans p JOIN users u ON u.id = p.user_id WHERE u.role = 'alumni' AND u.status = 'active'"),
        all<{ status: string, n: number }>(`
            SELECT i.status, COUNT(*) AS n FROM plan_items i JOIN plans p ON p.id = i.plan_id JOIN users u ON u.id = p.user_id
            WHERE u.role = 'alumni' AND u.status = 'active' GROUP BY i.status
        `),
    ]);
    const steps = Object.fromEntries(stepRows.map((row) => [row.status, row.n]));
    return { graduates: graduates ?? 0, todo: steps.todo ?? 0, doing: steps.doing ?? 0, done: steps.done ?? 0, skipped: steps.skipped ?? 0 };
}

// applications sent through Skillbridge (withdrawn ones left out)
export const applicationActivity = async () => {
    const [statusRows, graduates, jobs] = await Promise.all([
        all<{ status: string, n: number }>("SELECT status, COUNT(*) AS n FROM applications WHERE withdrawn_at IS NULL GROUP BY status"),
        scalar<number>("SELECT COUNT(DISTINCT applicant_id) FROM applications WHERE withdrawn_at IS NULL"),
        scalar<number>("SELECT COUNT(DISTINCT job_id) FROM applications WHERE withdrawn_at IS NULL"),
    ]);
    const byStatus = Object.fromEntries(statusRows.map((row) => [row.status, row.n]));
    return {
        total: Object.values(byStatus).reduce((sum, n) => sum + n, 0),
        graduates: graduates ?? 0,
        jobs: jobs ?? 0,
        byStatus: (Object.keys(APPLICATION_STATUSES) as (keyof typeof APPLICATION_STATUSES)[]).map((status) => ({
            status, label: APPLICATION_STATUSES[status], n: byStatus[status] ?? 0,
        })),
    };
}

// degree programs with verified graduates (for the filter)
export const outcomePrograms = () =>
    pluck<string>(`
        SELECT DISTINCT pr.program FROM profiles pr JOIN users u ON u.id = pr.user_id
        WHERE u.role = 'alumni' AND u.status = 'active' AND pr.program IS NOT NULL ORDER BY pr.program
    `);
