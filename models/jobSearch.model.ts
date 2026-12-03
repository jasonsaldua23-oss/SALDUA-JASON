// Recent job search history for alumni users, bounded to the latest 20 searches per user.
import { all, one, run, tx } from "@/lib/db";
import { nowIso } from "@/lib/time";
import type { JobFilters } from "@/models/job.model";

export const MAX_JOB_SEARCHES = 20;

export interface IJobSearch {
    id: number,
    userId: number,
    query: string,
    careerArea: string,
    region: string,
    jobType: string,
    workMode: string,
    skillId: number | null,
    createdAt: string,
}

type JobSearchRow = {
    id: number,
    user_id: number,
    query: string,
    career_area: string,
    region: string,
    job_type: string,
    work_mode: string,
    skill_id: number | null,
    created_at: string,
};

const toJobSearch = (row: JobSearchRow): IJobSearch => ({
    id: row.id,
    userId: row.user_id,
    query: row.query,
    careerArea: row.career_area,
    region: row.region,
    jobType: row.job_type,
    workMode: row.work_mode,
    skillId: row.skill_id,
    createdAt: row.created_at,
});

const normalizeFilters = (filters: JobFilters) => ({
    query: (filters.q ?? "").trim().replace(/\s+/g, " ").slice(0, 100),
    careerArea: (filters.area ?? "").trim(),
    region: (filters.region ?? "").trim(),
    jobType: (filters.jobType ?? "").trim(),
    workMode: (filters.workMode ?? "").trim(),
    skillId: filters.skillId ?? null,
});

const isEmptySearch = (normalized: ReturnType<typeof normalizeFilters>) =>
    !normalized.query && !normalized.careerArea && !normalized.region && !normalized.jobType && !normalized.workMode && normalized.skillId === null;

const sameSearch = (row: JobSearchRow, normalized: ReturnType<typeof normalizeFilters>) =>
    row.query.toLowerCase() === normalized.query.toLowerCase()
    && row.career_area === normalized.careerArea
    && row.region === normalized.region
    && row.job_type === normalized.jobType
    && row.work_mode === normalized.workMode
    && row.skill_id === normalized.skillId;

export const recordJobSearch = async (userId: number, filters: JobFilters, recordedAt = nowIso()): Promise<boolean> => {
    const normalized = normalizeFilters(filters);
    if (isEmptySearch(normalized)) return false;

    await tx(async () => {
        // Collapse consecutive identical searches (e.g., page reloads) by refreshing the timestamp.
        const latest = await one<JobSearchRow>(
            "SELECT * FROM job_searches WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1",
            [userId],
        );
        if (latest && sameSearch(latest, normalized)) {
            await run("UPDATE job_searches SET query = $1, created_at = $2 WHERE id = $3", [normalized.query, recordedAt, latest.id]);
            return;
        }

        await run(
            `INSERT INTO job_searches (user_id, query, career_area, region, job_type, work_mode, skill_id, created_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [userId, normalized.query, normalized.careerArea, normalized.region, normalized.jobType, normalized.workMode, normalized.skillId, recordedAt],
        );

        await run(
            `DELETE FROM job_searches
             WHERE user_id = $1
               AND id NOT IN (
                   SELECT id FROM job_searches
                   WHERE user_id = $1
                   ORDER BY created_at DESC, id DESC
                   LIMIT $2
               )`,
            [userId, MAX_JOB_SEARCHES],
        );
    });
    return true;
};

export const listRecentJobSearches = async (userId: number, limit = MAX_JOB_SEARCHES): Promise<IJobSearch[]> => {
    const rows = await all<JobSearchRow>(
        "SELECT * FROM job_searches WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT $2",
        [userId, limit],
    );
    return rows.map(toJobSearch);
};

export const clearJobSearches = async (userId: number): Promise<number> => {
    const res = await run("DELETE FROM job_searches WHERE user_id = $1", [userId]);
    return res.changes;
};
