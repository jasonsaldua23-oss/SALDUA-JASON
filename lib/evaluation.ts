// The research evaluation's rules (skillbridge-v2/src/Evaluation.php and Reports.php). No database access here, so
// every rule can be tested directly; models/evaluation.model.ts reads and writes the data.
import { SKILL_LEVELS } from "@/lib/constants";
import type { CandidateProfile, JobRequirements, MatchItem, MatchResult, MatchStatus } from "@/lib/matching";
import { cohensKappa, mean, pairedTest } from "@/lib/stats";

// targets from the proposal's specific objectives
export const TARGETS = {
    cases: 100,              // objective 6: complete paired cases
    precision: 0.8,          // objective 6: mean precision@5 for Skillbridge
    gain: 0.1,               // objective 6: improvement over the baseline
    evaluations: 120,        // objective 7: completed alumni evaluations
    recruitment: 150,        // objective 7: graduates recruited
    understanding: 0.8,      // objective 7: share reading their first explanation correctly
    skills: 100,             // objective 3: skills in the catalogue
    jobProfiles: 50,         // objective 3: job profiles from employers
    employers: 5,            // objective 2: employer organizations taking part
} as const;

export const LIST_SIZE = 5;          // precision@5
export const MIN_JOBS = 5;           // live jobs needed before cases can be made
export const MIN_SKILLS = 3;         // a profile complete enough to match on
export const MIN_PROFILE = 50;       // profile checklist percent
export const CHECK_QUESTIONS = 3;    // questions in one understanding check

// ---------- the documented baseline ----------

// The published BIT Connect study does not document its matching method, so it cannot be reproduced. The baseline is
// project-defined: the share of the job's listed skills the graduate holds at any level, plus 0.5 when the job's
// career area is one of their interests.
export const BASELINE_DESCRIPTION = "The share of a job's listed skills the graduate holds (at any level), plus 0.5 when the job's career area is one of their career interests.";

export const baselineScore = (candidate: CandidateProfile, job: JobRequirements) => {
    const held = job.skills.filter((skill) => candidate.skills.has(skill.skillId)).length;
    return (job.skills.length ? held / job.skills.length : 0) + (candidate.interests.includes(job.careerArea) ? 0.5 : 0);
}

export const rankByBaseline = <T extends { id: number, title: string, requirements: JobRequirements }>(candidate: CandidateProfile, jobs: T[]) =>
    jobs.map((job) => ({ job, score: baselineScore(candidate, job.requirements) }))
        .sort((a, b) => b.score - a.score || a.job.title.localeCompare(b.job.title) || a.job.id - b.job.id)
        .map(({ job }) => job);

// ---------- what reviewers read ----------

export type CaseProfile = {
    program: string | null, gradYear: number | null, employmentStatus: string | null,
    experience: string[],                // "2.5 years in Healthcare & Nursing"
    noExperience: boolean,
    skills: string[],                    // "Patient assessment (Working)"
    credentials: string[],
    interests: string[], regions: string[],
};

export type PoolJob = { jobId: number, title: string, orgName: string, careerArea: string, place: string, type: string, requirements: string };

export const requirementText = (job: JobRequirements) => {
    const essential = job.skills.filter((s) => s.essential).map((s) => `${s.name} (${SKILL_LEVELS[s.level]})`);
    const preferred = job.skills.filter((s) => !s.essential).map((s) => s.name);
    const credentials = job.credentials.map((c) => `${c.name}${c.mandatory ? " [required]" : ""}`);
    return [
        `Essential skills: ${essential.length ? essential.join(", ") : "none"}`,
        preferred.length ? `Preferred skills: ${preferred.join(", ")}` : "",
        credentials.length ? `Credentials: ${credentials.join(", ")}` : "",
        job.minYears > 0 ? `Experience: ${job.minYears}+ year(s) in ${job.careerArea}` : "",
    ].filter(Boolean).join(". ") + ".";
}

// Fisher–Yates with a caller's random source, so tests can fix the order
export const shuffle = <T>(items: T[], random: () => number = Math.random) => {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

// ---------- understanding checks ----------

// a small seeded random source, so a graduate sees the same questions for a job each time they open it
const seeded = (seed: string) => {
    let h = 1779033703 ^ seed.length;
    for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    return () => {
        h = Math.imul(h ^ (h >>> 16), 2246822507);
        h = Math.imul(h ^ (h >>> 13), 3266489909);
        return ((h ^= h >>> 16) >>> 0) / 4294967296;
    };
}

export type CheckQuestion = { key: string, label: string, actual: MatchStatus };

// Up to three requirements from the explanation (skills, credentials, experience), mixing met, not met and unknown
// where the job has them, so a graduate cannot score well by always giving the same answer.
export const understandingQuestions = (match: MatchResult, seed: string, count = CHECK_QUESTIONS): CheckQuestion[] => {
    const random = seeded(seed);
    const items = match.parts.flatMap((part) => part.items).filter((item: MatchItem) => item.kind !== "preference");
    const byStatus = (["met", "unmet", "unknown"] as const).map((status) => shuffle(items.filter((item) => item.status === status), random));
    const picked: MatchItem[] = [];
    // one of each status first, then the rest
    for (const group of byStatus) if (group.length && picked.length < count) picked.push(group.shift()!);
    const rest = shuffle(byStatus.flat(), random);
    while (picked.length < count && rest.length) picked.push(rest.shift()!);
    return shuffle(picked, random).map((item) => ({ key: item.key, label: item.label, actual: item.status }));
}

// ---------- results ----------

export type CaseForResults = { id: number, alumniId: number, skillbridge: number[], baseline: number[], poolSize: number, accessible: number };
export type Rating = { caseId: number, reviewerId: number, jobId: number, relevant: 0 | 1 };

export type CaseResult = { caseId: number, code: string, skillbridge: number, baseline: number, reviewers: number, accessible: number };

const summaryOf = (rows: CaseResult[]) => ({
    n: rows.length,
    skillbridge: mean(rows.map((row) => row.skillbridge)),
    baseline: mean(rows.map((row) => row.baseline)),
    paired: pairedTest(rows.map((row) => row.skillbridge - row.baseline)),
    twoReviewers: rows.filter((row) => row.reviewers >= 2).length,
    rows,
});

// A reviewer's ratings count for a case only once they have rated every job in its pool. A job's relevance is the
// mean of those reviewers' ratings; precision@5 is the sum over a method's five jobs divided by five. Cases with
// fewer than five accessible jobs are reported apart, as the proposal specifies. Agreement (Cohen's kappa) uses the
// first two complete reviewers of each case.
export const evaluationResults = (cases: CaseForResults[], ratings: Rating[], withdrawn: Set<number>) => {
    const byCase = new Map<number, Map<number, Map<number, 0 | 1>>>();
    for (const rating of ratings) {
        const reviewers = byCase.get(rating.caseId) ?? new Map();
        const jobs = reviewers.get(rating.reviewerId) ?? new Map();
        jobs.set(rating.jobId, rating.relevant);
        reviewers.set(rating.reviewerId, jobs);
        byCase.set(rating.caseId, reviewers);
    }
    const main: CaseResult[] = [], few: CaseResult[] = [];
    const pairs: [number, number][] = [];
    for (const c of cases) {
        if (withdrawn.has(c.id)) continue;
        const complete = Array.from(byCase.get(c.id)?.entries() ?? []).filter(([, jobs]) => jobs.size >= c.poolSize).sort(([a], [b]) => a - b);
        if (complete.length === 0) continue;
        const relevance = (jobId: number) => complete.reduce((sum, [, jobs]) => sum + (jobs.get(jobId) ?? 0), 0) / complete.length;
        const precision = (ids: number[]) => ids.reduce((sum, id) => sum + relevance(id), 0) / LIST_SIZE;
        const row: CaseResult = {
            caseId: c.id, code: `G-${String(c.alumniId).padStart(4, "0")}`, skillbridge: precision(c.skillbridge), baseline: precision(c.baseline),
            reviewers: complete.length, accessible: c.accessible,
        };
        (c.accessible < LIST_SIZE ? few : main).push(row);
        if (complete.length >= 2) {
            const [[, first], [, second]] = complete;
            for (const [jobId, value] of Array.from(first.entries())) if (second.has(jobId)) pairs.push([value, second.get(jobId)!]);
        }
    }
    return { ...summaryOf(main), kappa: cohensKappa(pairs), few: summaryOf(few) };
}

// Objective 7: a graduate reads an explanation correctly when every question of the FIRST check they answered is right
// (later checks are left out, so practice does not inflate the result).
export const understandingRate = (answers: { userId: number, jobId: number, correct: 0 | 1 }[]) => {
    const first = new Map<number, { jobId: number, allRight: boolean }>();
    for (const answer of answers) {
        const entry = first.get(answer.userId);
        if (!entry) first.set(answer.userId, { jobId: answer.jobId, allRight: answer.correct === 1 });
        else if (entry.jobId === answer.jobId && answer.correct === 0) entry.allRight = false;
    }
    const people = first.size;
    const right = Array.from(first.values()).filter((entry) => entry.allRight).length;
    const correctAnswers = answers.filter((answer) => answer.correct === 1).length;
    return {
        people, right, rate: people ? right / people : null,
        answers: answers.length, itemRate: answers.length ? correctAnswers / answers.length : null,
    };
}

// ---------- the feedback questionnaire ----------

export const FEEDBACK_QUESTIONS = [
    "The jobs suggested to me were relevant.",
    "I understood why each job was suggested.",
    "I understood what I was missing for a job.",
    "The development suggestions were realistic for me.",
    "Skillbridge was easy to use.",
    "I would keep my profile up to date to use Skillbridge.",
] as const;

export const LIKERT = { 1: "Strongly disagree", 2: "Disagree", 3: "Agree", 4: "Strongly agree" } as const;
