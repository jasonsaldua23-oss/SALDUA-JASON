import { all, one, pluck, run, scalar, tx } from "@/lib/db";
import { APPLICATION_STATUSES, JOB_TYPES, WORK_MODES, type SkillLevel } from "@/lib/constants";
import { containsPattern } from "@/lib/sql";
import { manilaToday } from "@/lib/personal";
import { nowIso } from "@/lib/time";
import type { CandidateProfile, JobRequirements, MatchWeights } from "@/lib/matching";
import { yearsByArea } from "@/lib/matching";
import { credentialIdFor } from "./certification.model";
import { listExperience, listExperienceByUsers } from "./experience.model";

export { APPLICATION_STATUSES, JOB_TYPES, WORK_MODES };
export type WorkMode = keyof typeof WORK_MODES;
export type JobType = keyof typeof JOB_TYPES;
export type ApplicationStatus = keyof typeof APPLICATION_STATUSES;

export interface IJobSkill { skillId: number, name: string, level: SkillLevel, essential: boolean }
export interface IJobCredential { credentialId: number, name: string, mandatory: boolean }

export interface IJob {
    id: number,
    posterId: number,
    orgName: string,
    title: string,
    description: string,
    careerArea: string,
    region: string,
    location: string,
    workMode: WorkMode,
    jobType: JobType,
    minYears: number,
    salary: string,
    closesOn: string | null,
    status: "open" | "closed",
    hiddenAt: string | null,
    createdAt: string,
    poster: { slug: string, firstName: string, lastName: string, role: string, photoFileId: string | null },
    skills: IJobSkill[],
    credentials: IJobCredential[],
}

export type JobInput = {
    orgName: string, title: string, description: string, careerArea: string, region: string, location: string,
    workMode: WorkMode, jobType: JobType, minYears: number, salary: string, closesOn: string | null,
    skills: { skillId: number, level: SkillLevel, essential: boolean }[],
    credentials: { name: string, mandatory: boolean }[],
};

const today = () => manilaToday();

type JobRow = {
    id: number, poster_id: number, org_name: string, title: string, description: string, career_area: string, region: string, location: string,
    work_mode: WorkMode, job_type: JobType, min_years: number, salary: string, closes_on: string | null, status: "open" | "closed",
    hidden_at: string | null, created_at: string, p_slug: string, p_first: string, p_last: string, p_role: string, p_photo: string | null,
};

const SELECT_JOBS = `
    SELECT j.*, u.slug AS p_slug, u.first_name AS p_first, u.last_name AS p_last, u.role AS p_role, pr.photo_file_id AS p_photo
    FROM jobs j JOIN users u ON u.id = j.poster_id LEFT JOIN profiles pr ON pr.user_id = u.id`;

const hydrate = async (rows: JobRow[]): Promise<IJob[]> => {
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.id);
    const [skills, credentials] = await Promise.all([
        all<{ job_id: number, skill_id: number, name: string, level: SkillLevel, essential: number }>(`
            SELECT js.job_id, js.skill_id, s.name, js.level, js.essential FROM job_skills js JOIN skills s ON s.id = js.skill_id
            WHERE js.job_id = ANY($1::int[]) ORDER BY js.essential DESC, js.level DESC, s.name
        `, [ids]),
        all<{ job_id: number, credential_id: number, name: string, mandatory: number }>(`
            SELECT jc.job_id, jc.credential_id, c.name, jc.mandatory FROM job_credentials jc JOIN credentials c ON c.id = jc.credential_id
            WHERE jc.job_id = ANY($1::int[]) ORDER BY jc.mandatory DESC, c.name
        `, [ids]),
    ]);

    return rows.map((row) => ({
        id: row.id, posterId: row.poster_id, orgName: row.org_name, title: row.title, description: row.description, careerArea: row.career_area,
        region: row.region, location: row.location, workMode: row.work_mode, jobType: row.job_type, minYears: row.min_years, salary: row.salary,
        closesOn: row.closes_on, status: row.status, hiddenAt: row.hidden_at, createdAt: row.created_at,
        poster: { slug: row.p_slug, firstName: row.p_first, lastName: row.p_last, role: row.p_role, photoFileId: row.p_photo },
        skills: skills.filter((s) => s.job_id === row.id).map((s) => ({ skillId: s.skill_id, name: s.name, level: s.level, essential: !!s.essential })),
        credentials: credentials.filter((c) => c.job_id === row.id).map((c) => ({ credentialId: c.credential_id, name: c.name, mandatory: !!c.mandatory })),
    }));
}

export const isJobOpen = (job: Pick<IJob, "status" | "hiddenAt" | "closesOn">) =>
    job.status === "open" && !job.hiddenAt && (!job.closesOn || job.closesOn >= today());

export const getJob = async (id: number) => (await hydrate(await all<JobRow>(`${SELECT_JOBS} WHERE j.id = $1`, [id])))[0];

export const getJobs = async (ids: number[]) => {
    if (ids.length === 0) return [];
    const jobs = await hydrate(await all<JobRow>(`${SELECT_JOBS} WHERE j.id = ANY($1::int[])`, [ids]));
    return ids.map((id) => jobs.find((job) => job.id === id)).filter((job): job is IJob => !!job);
}

export type JobFilters = { q?: string, region?: string, jobType?: string, workMode?: string, area?: string, skillId?: number };

export const listOpenJobs = async (filters: JobFilters = {}, limit = 200) => {
    const params: (string | number)[] = [today()];
    const p = (v: string | number) => { params.push(v); return `$${params.length}`; };
    const where = ["j.status = 'open' AND j.hidden_at IS NULL AND (j.closes_on IS NULL OR j.closes_on >= $1)"];
    if (filters.q) {
        const pat = p(containsPattern(filters.q));
        where.push(`(j.title ILIKE ${pat} ESCAPE '\\' OR j.org_name ILIKE ${pat} ESCAPE '\\' OR j.description ILIKE ${pat} ESCAPE '\\')`);
    }
    if (filters.region) where.push(`j.region = ${p(filters.region)}`);
    if (filters.jobType) where.push(`j.job_type = ${p(filters.jobType)}`);
    if (filters.workMode) where.push(`j.work_mode = ${p(filters.workMode)}`);
    if (filters.area) where.push(`j.career_area = ${p(filters.area)}`);
    if (filters.skillId) where.push(`EXISTS (SELECT 1 FROM job_skills js WHERE js.job_id = j.id AND js.skill_id = ${p(filters.skillId)})`);
    const lim = p(limit);
    return hydrate(await all<JobRow>(`${SELECT_JOBS} WHERE ${where.join(" AND ")} ORDER BY j.created_at DESC LIMIT ${lim}`, params));
}

export const listJobsByPoster = async (posterId: number) =>
    hydrate(await all<JobRow>(`${SELECT_JOBS} WHERE j.poster_id = $1 ORDER BY j.created_at DESC`, [posterId]));

export const countApplicants = async (jobId: number) =>
    (await scalar<number>("SELECT COUNT(*) FROM applications WHERE job_id = $1 AND withdrawn_at IS NULL", [jobId])) ?? 0;

const writeRequirements = async (jobId: number, posterId: number, input: JobInput) => {
    await run("DELETE FROM job_skills WHERE job_id = $1", [jobId]);
    await run("DELETE FROM job_credentials WHERE job_id = $1", [jobId]);
    for (const skill of input.skills) {
        await run("INSERT INTO job_skills (job_id, skill_id, level, essential) VALUES ($1, $2, $3, $4)", [jobId, skill.skillId, skill.level, skill.essential ? 1 : 0]);
    }
    for (const credential of input.credentials) {
        const credentialId = await credentialIdFor(credential.name, posterId);
        await run(
            "INSERT INTO job_credentials (job_id, credential_id, mandatory) VALUES ($1, $2, $3) ON CONFLICT (job_id, credential_id) DO NOTHING",
            [jobId, credentialId, credential.mandatory ? 1 : 0],
        );
    }
}

export const createJob = (posterId: number, input: JobInput) =>
    tx(async () => {
        const id = (await scalar<number>(`
            INSERT INTO jobs (poster_id, org_name, title, description, career_area, region, location, work_mode, job_type, min_years, salary, closes_on)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
            RETURNING id
        `, [
            posterId, input.orgName, input.title, input.description, input.careerArea, input.region,
            input.location, input.workMode, input.jobType, input.minYears, input.salary, input.closesOn,
        ]))!;
        await writeRequirements(id, posterId, input);
        return id;
    });

export const updateJob = (jobId: number, posterId: number, input: JobInput) =>
    tx(async () => {
        const changed = (await run(`
            UPDATE jobs SET org_name = $1, title = $2, description = $3, career_area = $4, region = $5,
                   location = $6, work_mode = $7, job_type = $8, min_years = $9, salary = $10,
                   closes_on = $11, updated_at = $12
            WHERE id = $13 AND poster_id = $14
        `, [
            input.orgName, input.title, input.description, input.careerArea, input.region,
            input.location, input.workMode, input.jobType, input.minYears, input.salary,
            input.closesOn, nowIso(), jobId, posterId,
        ])).changes;
        if (!changed) return false;
        await writeRequirements(jobId, posterId, input);
        return true;
    });

export const setJobStatus = async (jobId: number, posterId: number, status: "open" | "closed") =>
    (await run("UPDATE jobs SET status = $1, updated_at = $2 WHERE id = $3 AND poster_id = $4", [status, nowIso(), jobId, posterId])).changes > 0;

// ---------- saved jobs ----------

export const toggleSavedJob = async (userId: number, jobId: number) => {
    if ((await run("DELETE FROM saved_jobs WHERE user_id = $1 AND job_id = $2", [userId, jobId])).changes) return false;
    await run("INSERT INTO saved_jobs (user_id, job_id) VALUES ($1, $2) ON CONFLICT (user_id, job_id) DO NOTHING", [userId, jobId]);
    return true;
}

export const listSavedJobIds = (userId: number) =>
    pluck<number>("SELECT job_id FROM saved_jobs WHERE user_id = $1 ORDER BY created_at DESC", [userId]);

// ---------- applications ----------

export interface IApplication {
    id: number,
    jobId: number,
    applicantId: number,
    note: string,
    snapshot: ApplicationSnapshot,
    matchScore: number,
    status: ApplicationStatus,
    statusMessage: string,
    withdrawnAt: string | null,
    createdAt: string,
    updatedAt: string,
}

export type ApplicationSnapshot = {
    name: string, email: string, headline: string, location: string, slug: string,
    school?: string, program: string | null, gradYear: number | null,
    experience: { title: string, company: string, careerArea: string, startMonth: string, endMonth: string | null }[],
    skills: { name: string, level: SkillLevel }[],
    certifications: { name: string, issuer: string, checked?: boolean }[],
    match: { score: number, upTo: number, summary: string, missingRequired: string[], parts: { label: string, points: number, earned: number }[] },
};

const readSnapshot = (json: string): ApplicationSnapshot => {
    const { specialization, ...snapshot } = JSON.parse(json);
    return { ...snapshot, program: snapshot.program ?? specialization ?? null };
}

type ApplicationRow = {
    id: number, job_id: number, applicant_id: number, note: string, snapshot: string, match_score: number, status: ApplicationStatus,
    status_message: string, withdrawn_at: string | null, created_at: string, updated_at: string,
};
const toApplication = (row: ApplicationRow): IApplication => ({
    id: row.id, jobId: row.job_id, applicantId: row.applicant_id, note: row.note, snapshot: readSnapshot(row.snapshot), matchScore: row.match_score,
    status: row.status, statusMessage: row.status_message, withdrawnAt: row.withdrawn_at, createdAt: row.created_at, updatedAt: row.updated_at,
});

export const findApplication = async (jobId: number, applicantId: number) => {
    const row = await one<ApplicationRow>("SELECT * FROM applications WHERE job_id = $1 AND applicant_id = $2", [jobId, applicantId]);
    return row ? toApplication(row) : undefined;
}

export const findApplicationById = async (id: number) => {
    const row = await one<ApplicationRow>("SELECT * FROM applications WHERE id = $1", [id]);
    return row ? toApplication(row) : undefined;
}

export const saveApplication = async (jobId: number, applicantId: number, note: string, snapshot: ApplicationSnapshot) => {
    const now = nowIso();
    // Fix: duplicate submissions must not reset an employer's decision; only withdrawn applications restart.
    return (await run(`
        INSERT INTO applications (job_id, applicant_id, note, snapshot, match_score, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT(job_id, applicant_id) DO UPDATE SET note = excluded.note, snapshot = excluded.snapshot, match_score = excluded.match_score,
            status = 'received', status_message = '', withdrawn_at = NULL, created_at = excluded.created_at, updated_at = excluded.updated_at
        WHERE applications.withdrawn_at IS NOT NULL
    `, [jobId, applicantId, note, JSON.stringify(snapshot), snapshot.match.score, now, now])).changes > 0;
}

export const withdrawApplication = async (applicationId: number, applicantId: number) => {
    const now = nowIso();
    return (await run(
        "UPDATE applications SET withdrawn_at = $1, updated_at = $2 WHERE id = $3 AND applicant_id = $4 AND withdrawn_at IS NULL",
        [now, now, applicationId, applicantId],
    )).changes > 0;
}

export const listApplicationsForJob = async (jobId: number) =>
    (await all<ApplicationRow>("SELECT * FROM applications WHERE job_id = $1 AND withdrawn_at IS NULL ORDER BY match_score DESC, created_at", [jobId]))
        .map(toApplication);

export const listApplicationsByApplicant = async (applicantId: number) =>
    (await all<ApplicationRow>("SELECT * FROM applications WHERE applicant_id = $1 ORDER BY (withdrawn_at IS NOT NULL), updated_at DESC", [applicantId]))
        .map(toApplication);

export const setApplicationStatus = async (applicationId: number, status: ApplicationStatus, message: string) =>
    (await run(
        "UPDATE applications SET status = $1, status_message = $2, updated_at = $3 WHERE id = $4 AND withdrawn_at IS NULL",
        [status, message, nowIso(), applicationId],
    )).changes > 0;

// ---------- the data matching needs ----------

export const loadMatchWeights = async (): Promise<MatchWeights> => {
    const value = await scalar<string>("SELECT value FROM settings WHERE key = 'match_weights'");
    return value ? JSON.parse(value) : { skills: 50, cred: 20, exp: 20, pref: 10 };
}

export const loadCandidate = async (userId: number): Promise<CandidateProfile> => {
    const [flags, experience, credentials, skillRows, interests, regions] = await Promise.all([
        one<{ no_experience: number, no_certifications: number }>("SELECT no_experience, no_certifications FROM profiles WHERE user_id = $1", [userId]),
        listExperience(userId),
        pluck<number>("SELECT credential_id FROM certifications WHERE user_id = $1", [userId]),
        all<{ skill_id: number, level: SkillLevel }>("SELECT skill_id, level FROM user_skills WHERE user_id = $1", [userId]),
        pluck<string>("SELECT career_area FROM career_interests WHERE user_id = $1", [userId]),
        pluck<string>("SELECT region FROM preferred_regions WHERE user_id = $1", [userId]),
    ]);
    return {
        skills: new Map(skillRows.map((row) => [row.skill_id, row.level])),
        credentials: new Set(credentials),
        credentialsKnown: credentials.length > 0 || !!flags?.no_certifications,
        experienceKnown: experience.length > 0 || !!flags?.no_experience,
        yearsByArea: yearsByArea(experience),
        interests,
        regions,
    };
}

export const loadCandidates = async (userIds: number[]): Promise<Map<number, CandidateProfile>> => {
    const unique = Array.from(new Set(userIds));
    const result = new Map<number, CandidateProfile>();
    if (unique.length === 0) return result;
    const [flagRows, expByUser, certRows, skillRows, interestRows, regionRows] = await Promise.all([
        all<{ user_id: number, no_experience: number, no_certifications: number }>(
            "SELECT user_id, no_experience, no_certifications FROM profiles WHERE user_id = ANY($1::int[])",
            [unique],
        ),
        listExperienceByUsers(unique),
        all<{ user_id: number, credential_id: number }>(
            "SELECT user_id, credential_id FROM certifications WHERE user_id = ANY($1::int[])",
            [unique],
        ),
        all<{ user_id: number, skill_id: number, level: SkillLevel }>(
            "SELECT user_id, skill_id, level FROM user_skills WHERE user_id = ANY($1::int[])",
            [unique],
        ),
        all<{ user_id: number, career_area: string }>(
            "SELECT user_id, career_area FROM career_interests WHERE user_id = ANY($1::int[])",
            [unique],
        ),
        all<{ user_id: number, region: string }>(
            "SELECT user_id, region FROM preferred_regions WHERE user_id = ANY($1::int[])",
            [unique],
        ),
    ]);

    const flagsByUser = new Map(flagRows.map((row) => [row.user_id, row]));
    const certsByUser = new Map<number, number[]>();
    for (const row of certRows) {
        const list = certsByUser.get(row.user_id);
        if (list) list.push(row.credential_id);
        else certsByUser.set(row.user_id, [row.credential_id]);
    }
    const skillsByUser = new Map<number, Map<number, SkillLevel>>();
    for (const row of skillRows) {
        let map = skillsByUser.get(row.user_id);
        if (!map) { map = new Map(); skillsByUser.set(row.user_id, map); }
        map.set(row.skill_id, row.level);
    }
    const interestsByUser = new Map<number, string[]>();
    for (const row of interestRows) {
        const list = interestsByUser.get(row.user_id);
        if (list) list.push(row.career_area);
        else interestsByUser.set(row.user_id, [row.career_area]);
    }
    const regionsByUser = new Map<number, string[]>();
    for (const row of regionRows) {
        const list = regionsByUser.get(row.user_id);
        if (list) list.push(row.region);
        else regionsByUser.set(row.user_id, [row.region]);
    }

    for (const userId of unique) {
        const flags = flagsByUser.get(userId);
        const experience = expByUser.get(userId) ?? [];
        const credentials = certsByUser.get(userId) ?? [];
        result.set(userId, {
            skills: skillsByUser.get(userId) ?? new Map(),
            credentials: new Set(credentials),
            credentialsKnown: credentials.length > 0 || !!flags?.no_certifications,
            experienceKnown: experience.length > 0 || !!flags?.no_experience,
            yearsByArea: yearsByArea(experience),
            interests: interestsByUser.get(userId) ?? [],
            regions: regionsByUser.get(userId) ?? [],
        });
    }
    return result;
}

export const requirementsOf = (job: IJob): JobRequirements => ({
    careerArea: job.careerArea, region: job.region, minYears: job.minYears,
    skills: job.skills.map((s) => ({ skillId: s.skillId, name: s.name, level: s.level, essential: s.essential })),
    credentials: job.credentials.map((c) => ({ credentialId: c.credentialId, name: c.name, mandatory: c.mandatory })),
});

export const listActiveAlumniIds = () =>
    pluck<number>("SELECT id FROM users WHERE role = 'alumni' AND status = 'active'");
