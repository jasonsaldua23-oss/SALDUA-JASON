// Data for the research evaluation (rules in lib/evaluation.ts). Only consenting graduates are ever used.
import { randomBytes } from "crypto";
import { all, one, pluck, run, scalar, tx } from "@/lib/db";
import { JOB_TYPES, SKILL_LEVELS } from "@/lib/constants";
import {
    LIST_SIZE, MIN_JOBS, MIN_PROFILE, MIN_SKILLS, rankByBaseline, requirementText, shuffle,
    type CaseForResults, type CaseProfile, type PoolJob, type Rating,
} from "@/lib/evaluation";
import { compareMatches, scoreMatch, type CandidateProfile, type MatchStatus } from "@/lib/matching";
import { profileStrength } from "@/lib/profile-strength";
import { manilaToday, nowIso } from "@/lib/time";
import { listCertifications } from "./certification.model";
import { listOpenJobs, loadCandidate, loadCandidates, loadMatchWeights, requirementsOf } from "./job.model";
import { getFullProfile } from "./profile.model";
import { listUserSkills } from "./skill.model";

const CONSENTED = "user_id IN (SELECT p.user_id FROM profiles p JOIN users u ON u.id = p.user_id WHERE p.research_consent = 1 AND u.role = 'alumni' AND u.status = 'active')";

// ---------- consent ----------

export const hasResearchConsent = async (userId: number) =>
    (await scalar<number>("SELECT research_consent FROM profiles WHERE user_id = $1", [userId])) === 1;

export const setResearchConsent = async (userId: number, consent: boolean) =>
    (await run(
        "UPDATE profiles SET research_consent = $1, research_consent_at = $2 WHERE user_id = $3 AND research_consent <> $4",
        [consent ? 1 : 0, nowIso(), userId, consent ? 1 : 0],
    )).changes > 0;

export const countRecruited = async () =>
    (await scalar<number>(`SELECT COUNT(*) FROM profiles WHERE ${CONSENTED}`)) ?? 0;

// ---------- understanding checks ----------

export type CheckAnswer = { itemKey: string, itemLabel: string, answer: MatchStatus, actual: MatchStatus, correct: boolean };

export const listCheckAnswers = async (userId: number, jobId: number) =>
    (await all<Omit<CheckAnswer, "correct"> & { correct: number }>(`
        SELECT item_key AS "itemKey", item_label AS "itemLabel", answer, actual, correct FROM understanding_checks
        WHERE user_id = $1 AND job_id = $2 ORDER BY id
    `, [userId, jobId])).map((row) => ({ ...row, correct: row.correct === 1 }));

export const hasAnsweredACheck = async (userId: number) =>
    !!(await one("SELECT 1 FROM understanding_checks WHERE user_id = $1 LIMIT 1", [userId]));

export const saveUnderstandingCheck = (userId: number, jobId: number, answers: { key: string, label: string, answer: MatchStatus, actual: MatchStatus }[]) =>
    tx(async () => {
        if (await one("SELECT 1 FROM understanding_checks WHERE user_id = $1 AND job_id = $2", [userId, jobId])) return false;
        for (const a of answers) {
            await run(
                "INSERT INTO understanding_checks (user_id, job_id, item_key, item_label, answer, actual, correct) VALUES ($1, $2, $3, $4, $5, $6, $7)",
                [userId, jobId, a.key, a.label, a.answer, a.actual, a.answer === a.actual ? 1 : 0],
            );
        }
        return true;
    });

export const listConsentedCheckAnswers = () =>
    all<{ userId: number, jobId: number, correct: 0 | 1 }>(
        `SELECT user_id AS "userId", job_id AS "jobId", correct FROM understanding_checks WHERE ${CONSENTED} ORDER BY user_id, id`,
    );

// ---------- feedback questionnaire ----------

export type FeedbackAnswers = { q1: number, q2: number, q3: number, q4: number, q5: number, q6: number, comment: string };

export const getFeedback = (userId: number) =>
    one<FeedbackAnswers & { createdAt: string }>(
        'SELECT q1, q2, q3, q4, q5, q6, comment, created_at AS "createdAt" FROM evaluation_feedback WHERE user_id = $1',
        [userId],
    );

export const saveFeedback = async (userId: number, answers: FeedbackAnswers) =>
    (await run(`
        INSERT INTO evaluation_feedback (user_id, q1, q2, q3, q4, q5, q6, comment)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (user_id) DO NOTHING
    `, [userId, answers.q1, answers.q2, answers.q3, answers.q4, answers.q5, answers.q6, answers.comment])).changes > 0;

export const feedbackSummary = async () => {
    const row = (await one<{ n: number, q1: number | null, q2: number | null, q3: number | null, q4: number | null, q5: number | null, q6: number | null }>(`
        SELECT COUNT(*) AS n, AVG(q1) AS q1, AVG(q2) AS q2, AVG(q3) AS q3, AVG(q4) AS q4, AVG(q5) AS q5, AVG(q6) AS q6
        FROM evaluation_feedback WHERE ${CONSENTED}
    `))!;
    return { n: row.n, means: [row.q1, row.q2, row.q3, row.q4, row.q5, row.q6] };
}

export const countCompletedEvaluations = async () =>
    (await scalar<number>(`
        SELECT COUNT(*) FROM evaluation_feedback f
        WHERE ${CONSENTED.replace(/user_id IN/, "f.user_id IN")} AND EXISTS (SELECT 1 FROM understanding_checks c WHERE c.user_id = f.user_id)
    `)) ?? 0;

// ---------- frozen weights ----------

export const weightsFrozenAt = async () =>
    (await scalar<string>("SELECT value FROM settings WHERE key = 'match_weights_frozen_at'")) ?? null;

export const setWeightsFrozen = async (frozen: boolean) => {
    if (frozen) {
        const now = nowIso();
        await run("INSERT INTO settings (key, value, updated_at) VALUES ('match_weights_frozen_at', $1, $2) ON CONFLICT(key) DO NOTHING", [now, now]);
    } else {
        await run("DELETE FROM settings WHERE key = 'match_weights_frozen_at'");
    }
}

// ---------- cases ----------

export const countCases = async () => (await scalar<number>("SELECT COUNT(*) FROM eval_cases")) ?? 0;

export const listEligibleGraduates = async () => {
    const ids = await pluck<number>(`
        SELECT u.id FROM users u JOIN profiles p ON p.user_id = u.id
        WHERE u.role = 'alumni' AND u.status = 'active' AND p.research_consent = 1
          AND (SELECT COUNT(*) FROM user_skills s WHERE s.user_id = u.id) >= $1
        ORDER BY u.id
    `, [MIN_SKILLS]);
    const eligible: number[] = [];
    for (const id of ids) {
        if (profileStrength("alumni", await getFullProfile({ id, role: "alumni" })).percent >= MIN_PROFILE) eligible.push(id);
    }
    return eligible;
}

const cryptoRandom = () => randomBytes(4).readUInt32LE() / 2 ** 32;

const caseProfile = async (userId: number, preloaded?: CandidateProfile): Promise<CaseProfile> => {
    const [candidate, details, skills, certifications] = await Promise.all([
        preloaded ? Promise.resolve(preloaded) : loadCandidate(userId),
        one<{ program: string | null, gradYear: number | null, employmentStatus: string | null, noExperience: number }>(
            'SELECT program, grad_year AS "gradYear", employment_status AS "employmentStatus", no_experience AS "noExperience" FROM profiles WHERE user_id = $1',
            [userId],
        ),
        listUserSkills(userId),
        listCertifications(userId),
    ]);
    return {
        program: details!.program, gradYear: details!.gradYear, employmentStatus: details!.employmentStatus,
        experience: Array.from(candidate.yearsByArea.entries()).filter(([area]) => area !== "Other field")
            .map(([area, years]) => `${Math.round(years * 10) / 10} year(s) in ${area}`),
        noExperience: details!.noExperience === 1,
        skills: skills.map((skill) => `${skill.name} (${SKILL_LEVELS[skill.level]})`),
        credentials: certifications.map((cert) => cert.name),
        interests: candidate.interests, regions: candidate.regions,
    };
}

export type CreateCasesResult = { created: number, skipped: number, reason: string | null };

export const createCases = async (adminId: number, random: () => number = cryptoRandom): Promise<CreateCasesResult> => {
    if (!(await weightsFrozenAt())) return { created: 0, skipped: 0, reason: "Freeze the match weights first, so the method being evaluated cannot change." };
    const open = await listOpenJobs({}, 1000);
    if (open.length < MIN_JOBS) return { created: 0, skipped: 0, reason: `At least ${MIN_JOBS} open jobs are needed so every graduate has ${LIST_SIZE} to compare.` };
    const [weights, existingIds, eligibleIds] = await Promise.all([
        loadMatchWeights(),
        pluck<number>("SELECT alumni_id FROM eval_cases"),
        listEligibleGraduates(),
    ]);
    const entries = open.map((job) => ({ id: job.id, title: job.title, job, requirements: requirementsOf(job) }));
    const existing = new Set(existingIds);
    const toCreate = eligibleIds.filter((id) => !existing.has(id));
    const skipped = eligibleIds.length - toCreate.length;
    const candidates = await loadCandidates(toCreate);
    let created = 0;
    for (const userId of toCreate) {
        const candidate = candidates.get(userId)!;
        const profile = await caseProfile(userId, candidate);
        const ranked = entries.map((entry) => ({ entry, title: entry.title, match: scoreMatch(candidate, entry.requirements, weights) })).sort(compareMatches);
        const skillbridge = ranked.slice(0, LIST_SIZE).map(({ entry }) => entry.id);
        const baseline = rankByBaseline(candidate, entries).slice(0, LIST_SIZE).map((entry) => entry.id);
        const accessible = ranked.filter(({ match }) => match.missingRequired.length === 0).length;
        const pool: PoolJob[] = shuffle(Array.from(new Set([...skillbridge, ...baseline])), random).map((id) => {
            const { job, requirements } = entries.find((entry) => entry.id === id)!;
            return {
                jobId: id, title: job.title, orgName: job.orgName, careerArea: job.careerArea,
                place: [job.location, job.region].filter(Boolean).join(", "), type: JOB_TYPES[job.jobType], requirements: requirementText(requirements),
            };
        });
        const res = await run(`
            INSERT INTO eval_cases (alumni_id, profile_json, pool_json, skillbridge_json, baseline_json, weights_json, accessible_jobs, created_by)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            ON CONFLICT (alumni_id) DO NOTHING
        `, [userId, JSON.stringify(profile), JSON.stringify(pool), JSON.stringify(skillbridge), JSON.stringify(baseline), JSON.stringify(weights), accessible, adminId]);
        if (res.changes) created++;
    }
    return { created, skipped, reason: null };
}

export const withdrawnCaseIds = async () => new Set(await pluck<number>(`
    SELECT c.id FROM eval_cases c LEFT JOIN profiles p ON p.user_id = c.alumni_id LEFT JOIN users u ON u.id = c.alumni_id
    WHERE COALESCE(p.research_consent, 0) = 0 OR u.status IS DISTINCT FROM 'active'
`));

type CaseRow = { id: number, alumni_id: number, profile_json: string, pool_json: string, skillbridge_json: string, baseline_json: string, accessible_jobs: number, created_at: string };

export const listCasesForReviewer = async (reviewerId: number) => {
    const [withdrawn, ratedRows, caseRows] = await Promise.all([
        withdrawnCaseIds(),
        all<{ case_id: number, n: number }>("SELECT case_id, COUNT(*) AS n FROM eval_ratings WHERE reviewer_id = $1 GROUP BY case_id", [reviewerId]),
        all<Pick<CaseRow, "id" | "pool_json">>("SELECT id, pool_json FROM eval_cases ORDER BY id"),
    ]);
    const rated = new Map(ratedRows.map((row) => [row.case_id, row.n]));
    return caseRows
        .filter((row) => !withdrawn.has(row.id))
        .map((row) => ({ id: row.id, jobs: (JSON.parse(row.pool_json) as PoolJob[]).length, rated: rated.get(row.id) ?? 0 }));
}

export const getCaseForReview = async (caseId: number) => {
    if ((await withdrawnCaseIds()).has(caseId)) return undefined;
    const row = await one<Pick<CaseRow, "id" | "profile_json" | "pool_json">>("SELECT id, profile_json, pool_json FROM eval_cases WHERE id = $1", [caseId]);
    return row && { id: row.id, profile: JSON.parse(row.profile_json) as CaseProfile, pool: JSON.parse(row.pool_json) as PoolJob[] };
}

export const listReviewerRatings = async (caseId: number, reviewerId: number) =>
    new Map((await all<{ job_id: number, relevant: 0 | 1 }>(
        "SELECT job_id, relevant FROM eval_ratings WHERE case_id = $1 AND reviewer_id = $2",
        [caseId, reviewerId],
    )).map((row) => [row.job_id, row.relevant]));

export const saveReviewerRatings = (caseId: number, reviewerId: number, ratings: Map<number, 0 | 1>) =>
    tx(async () => {
        const now = nowIso();
        for (const [jobId, relevant] of Array.from(ratings.entries())) {
            await run(`
                INSERT INTO eval_ratings (case_id, reviewer_id, job_id, relevant, created_at, updated_at)
                VALUES ($1, $2, $3, $4, $5, $6)
                ON CONFLICT(case_id, reviewer_id, job_id) DO UPDATE SET relevant = excluded.relevant, updated_at = excluded.updated_at
            `, [caseId, reviewerId, jobId, relevant, now, now]);
        }
    });

export const loadResultsData = async () => {
    const [caseRows, ratings, withdrawn] = await Promise.all([
        all<CaseRow>("SELECT * FROM eval_cases ORDER BY id"),
        all<Rating>('SELECT case_id AS "caseId", reviewer_id AS "reviewerId", job_id AS "jobId", relevant FROM eval_ratings'),
        withdrawnCaseIds(),
    ]);
    const cases: CaseForResults[] = caseRows.map((row) => ({
        id: row.id, alumniId: row.alumni_id, skillbridge: JSON.parse(row.skillbridge_json), baseline: JSON.parse(row.baseline_json),
        poolSize: (JSON.parse(row.pool_json) as PoolJob[]).length, accessible: row.accessible_jobs,
    }));
    return { cases, ratings, withdrawn };
}

export const reviewerProgress = async () => {
    const [{ cases, ratings, withdrawn }, reviewers] = await Promise.all([
        loadResultsData(),
        all<{ id: number, firstName: string, lastName: string }>(
            'SELECT id, first_name AS "firstName", last_name AS "lastName" FROM users WHERE role = \'reviewer\' AND status = \'active\' ORDER BY last_name, first_name',
        ),
    ]);
    const live = cases.filter((c) => !withdrawn.has(c.id));
    return reviewers.map((reviewer) => ({
        ...reviewer,
        complete: live.filter((c) => ratings.filter((r) => r.caseId === c.id && r.reviewerId === reviewer.id).length >= c.poolSize).length,
    }));
}

export const catalogueFigures = async () => {
    const [skills, jobProfiles, employers, openJobs] = await Promise.all([
        scalar<number>("SELECT COUNT(*) FROM skills WHERE active = 1"),
        scalar<number>("SELECT COUNT(*) FROM jobs j JOIN users u ON u.id = j.poster_id WHERE u.role = 'employer' AND u.status = 'active' AND j.hidden_at IS NULL"),
        scalar<number>("SELECT COUNT(*) FROM users WHERE role = 'employer' AND status = 'active'"),
        scalar<number>(`
            SELECT COUNT(*) FROM jobs j JOIN users u ON u.id = j.poster_id
            WHERE j.status = 'open' AND j.hidden_at IS NULL AND u.status = 'active' AND (j.closes_on IS NULL OR j.closes_on >= $1)
        `, [manilaToday()]),
    ]);
    return { skills: skills ?? 0, jobProfiles: jobProfiles ?? 0, employers: employers ?? 0, openJobs: openJobs ?? 0 };
}

export const ratingRows = async () => {
    const { cases, ratings, withdrawn } = await loadResultsData();
    return ratings
        .filter((rating) => !withdrawn.has(rating.caseId))
        .sort((a, b) => a.caseId - b.caseId || a.reviewerId - b.reviewerId || a.jobId - b.jobId)
        .map((rating) => {
            const c = cases.find((x) => x.id === rating.caseId)!;
            return {
                caseId: rating.caseId, graduate: `G-${String(c.alumniId).padStart(4, "0")}`, reviewer: `R-${String(rating.reviewerId).padStart(4, "0")}`,
                jobId: rating.jobId, relevant: rating.relevant, inSkillbridge: c.skillbridge.includes(rating.jobId) ? 1 : 0,
                inBaseline: c.baseline.includes(rating.jobId) ? 1 : 0, accessibleJobs: c.accessible,
            };
        });
}
