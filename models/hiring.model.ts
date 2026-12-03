// The employer side of jobs: pipeline counts, recent applicants, open-to-work graduates and invitations.
import { all, one, pluck, run, scalar } from "@/lib/db";
import { manilaToday } from "@/lib/personal";
import { nowIso } from "@/lib/time";
import type { ApplicationStatus } from "./job.model";

export type Pipeline = Record<ApplicationStatus, number>;
const EMPTY_PIPELINE: Pipeline = { received: 0, shortlisted: 0, interview: 0, hired: 0, not_selected: 0 };

// active applications per stage, for each of these jobs
export const pipelineCounts = async (jobIds: number[]) => {
    const rows = jobIds.length
        ? await all<{ job_id: number, status: ApplicationStatus, n: number }>(`
            SELECT job_id, status, COUNT(*) AS n FROM applications
            WHERE withdrawn_at IS NULL AND job_id = ANY($1::int[]) GROUP BY job_id, status
        `, [jobIds])
        : [];
    const result = new Map<number, Pipeline>(jobIds.map((id) => [id, { ...EMPTY_PIPELINE }]));
    for (const row of rows) result.get(row.job_id)![row.status] = row.n;
    return result;
}

export const hiringStats = async (posterId: number) => {
    const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const today = manilaToday();
    const row = await one<{ openJobs: number, applicants: number, toReview: number, newThisWeek: number, interviews: number, hired: number }>(`
        SELECT
            (SELECT COUNT(*) FROM jobs j WHERE j.poster_id = $1 AND j.status = 'open' AND j.hidden_at IS NULL AND (j.closes_on IS NULL OR j.closes_on >= $2)) AS "openJobs",
            COUNT(a.id) AS applicants,
            COUNT(a.id) FILTER (WHERE a.status = 'received') AS "toReview",
            COUNT(a.id) FILTER (WHERE a.created_at >= $3) AS "newThisWeek",
            COUNT(a.id) FILTER (WHERE a.status = 'interview') AS interviews,
            COUNT(a.id) FILTER (WHERE a.status = 'hired') AS hired
        FROM jobs j JOIN applications a ON a.job_id = j.id AND a.withdrawn_at IS NULL
        WHERE j.poster_id = $1
    `, [posterId, today, since]);
    return row ?? { openJobs: 0, applicants: 0, toReview: 0, newThisWeek: 0, interviews: 0, hired: 0 };
}

// applications still waiting for a first look, for the navigation badge
export const countToReview = async (posterId: number) =>
    (await scalar<number>(`
        SELECT COUNT(*) FROM applications a JOIN jobs j ON j.id = a.job_id
        WHERE j.poster_id = $1 AND a.withdrawn_at IS NULL AND a.status = 'received'
    `, [posterId])) ?? 0;

export type RecentApplicant = {
    applicationId: number, jobId: number, jobTitle: string, name: string, slug: string, matchScore: number, missingRequired: boolean, status: ApplicationStatus, createdAt: string,
};

export const recentApplicants = async (posterId: number, limit = 6): Promise<RecentApplicant[]> => {
    const rows = await all<Omit<RecentApplicant, "missingRequired"> & { snapshot: string }>(`
        SELECT a.id AS "applicationId", j.id AS "jobId", j.title AS "jobTitle", u.first_name || ' ' || u.last_name AS name, u.slug,
               a.match_score AS "matchScore", a.snapshot, a.status, a.created_at AS "createdAt"
        FROM applications a JOIN jobs j ON j.id = a.job_id JOIN users u ON u.id = a.applicant_id
        WHERE j.poster_id = $1 AND a.withdrawn_at IS NULL
        ORDER BY a.created_at DESC LIMIT $2
    `, [posterId, limit]);
    return rows.map(({ snapshot, ...rest }) => {
        let missingRequired = false;
        try {
            const parsed = JSON.parse(snapshot) as { match?: { missingRequired?: unknown[] } };
            missingRequired = (parsed.match?.missingRequired?.length ?? 0) > 0;
        } catch { /* ignore malformed snapshot */ }
        return { ...rest, missingRequired };
    });
};

// ---------- open to opportunities ----------

export const isOpenToWork = async (userId: number) =>
    !!(await scalar<number>("SELECT open_to_work FROM profiles WHERE user_id = $1", [userId]));

export const setOpenToWork = async (userId: number, open: boolean) =>
    (await run("UPDATE profiles SET open_to_work = $1, updated_at = $2 WHERE user_id = $3", [open ? 1 : 0, nowIso(), userId])).changes > 0;

// verified graduates who let employers find them
export const listOpenToWorkAlumni = () =>
    all<{ id: number, slug: string, firstName: string, lastName: string, headline: string, photoFileId: string | null, program: string | null, gradYear: number | null, location: string }>(`
        SELECT u.id, u.slug, u.first_name AS "firstName", u.last_name AS "lastName", COALESCE(pr.headline, '') AS headline, pr.photo_file_id AS "photoFileId",
               pr.program, pr.grad_year AS "gradYear", COALESCE(pr.location, '') AS location
        FROM users u JOIN profiles pr ON pr.user_id = u.id
        WHERE u.role = 'alumni' AND u.status = 'active' AND pr.open_to_work = 1
    `);

// ---------- invitations ----------

export const listActiveApplicantIds = async (jobId: number) =>
    new Set(await pluck<number>("SELECT applicant_id FROM applications WHERE job_id = $1 AND withdrawn_at IS NULL", [jobId]));

export const inviteToApply = async (jobId: number, alumniId: number, invitedBy: number) =>
    (await run("INSERT INTO job_invites (job_id, alumni_id, invited_by) VALUES ($1, $2, $3) ON CONFLICT (job_id, alumni_id) DO NOTHING", [jobId, alumniId, invitedBy])).changes > 0;

export const listInvitedIds = async (jobId: number) =>
    new Set(await pluck<number>("SELECT alumni_id FROM job_invites WHERE job_id = $1", [jobId]));

export type JobInvite = { jobId: number, title: string, orgName: string, createdAt: string, applied: boolean };

// invitations a graduate received for jobs still open
export const listInvitesFor = async (alumniId: number): Promise<JobInvite[]> =>
    (await all<Omit<JobInvite, "applied"> & { applied: boolean }>(`
        SELECT i.job_id AS "jobId", j.title, j.org_name AS "orgName", i.created_at AS "createdAt",
               EXISTS (SELECT 1 FROM applications a WHERE a.job_id = j.id AND a.applicant_id = i.alumni_id AND a.withdrawn_at IS NULL) AS applied
        FROM job_invites i JOIN jobs j ON j.id = i.job_id
        WHERE i.alumni_id = $1 AND j.status = 'open' AND j.hidden_at IS NULL AND (j.closes_on IS NULL OR j.closes_on >= $2)
        ORDER BY i.created_at DESC
    `, [alumniId, manilaToday()])).map((row) => ({ ...row, applied: !!row.applied }));
