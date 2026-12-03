// Search-Based Content Filtering with Implicit Feedback and Exponential Time Decay.
// Surfaces open jobs aligned with an alumnus's recent searches without changing their 4-part profile match score.
import { JOB_TYPES, WORK_MODES } from "@/lib/constants";
import { compareMatches, type MatchResult } from "@/lib/matching";
import type { IJob } from "@/models/job.model";
import type { IJobSearch } from "@/models/jobSearch.model";

export const SEARCH_HALF_LIFE_DAYS = 14;
export const DEFAULT_SEARCH_REC_LIMIT = 4;

const MS_PER_DAY = 86_400_000;
const SCORE_EPSILON = 1e-6;
const MAX_TOKENS_PER_QUERY = 5;

const STOP_WORDS = new Set([
    "a", "an", "and", "at", "by", "for", "from", "hiring", "in", "is", "job", "jobs",
    "near", "of", "on", "or", "the", "to", "with", "work",
]);

const SIGNAL_WEIGHTS = {
    titlePhrase: 6,
    titleToken: 4,
    skillFilter: 5,
    skillToken: 3.5,
    areaFilter: 3.5,
    orgToken: 3,
    regionFilter: 3,
    areaToken: 2,
    locationToken: 2,
    descToken: 1.5,
    jobTypeFilter: 1.5,
    workModeFilter: 1.5,
} as const;

export type SearchCandidateJob = {
    job: IJob,
    title: string,
    match: MatchResult,
};

export type SearchRecommendation = {
    job: IJob,
    match: MatchResult,
    searchScore: number,
    reason: string,
    matchedSignals: string[],
};

export const tokenizeSearchQuery = (query: string): string[] => {
    const cleaned = query.trim().toLowerCase();
    if (!cleaned) return [];
    const raw = cleaned.split(/[^a-z0-9#+]+/i).filter(Boolean);
    const seen = new Set<string>();
    const tokens: string[] = [];
    for (const token of raw) {
        if (token.length < 2 || STOP_WORDS.has(token) || seen.has(token)) continue;
        seen.add(token);
        tokens.push(token);
        if (tokens.length >= MAX_TOKENS_PER_QUERY) break;
    }
    if (tokens.length === 0 && cleaned.length >= 2) return [cleaned];
    return tokens;
};

export const timeDecayWeight = (createdAt: string, now: Date = new Date(), halfLifeDays = SEARCH_HALF_LIFE_DAYS): number => {
    const parsed = Date.parse(createdAt);
    if (Number.isNaN(parsed)) return 1;
    const ageDays = Math.max(0, (now.getTime() - parsed) / MS_PER_DAY);
    return Math.pow(0.5, ageDays / halfLifeDays);
};

const addSignal = (signals: Map<string, { label: string, weight: number }>, key: string, label: string, weight: number) => {
    const existing = signals.get(key);
    if (existing) existing.weight += weight;
    else signals.set(key, { label, weight });
};

const scoreJobAgainstSearches = (
    job: IJob,
    searches: readonly IJobSearch[],
    skillNames: ReadonlyMap<number, string>,
    now: Date,
) => {
    const titleLower = job.title.toLowerCase();
    const orgLower = job.orgName.toLowerCase();
    const areaLower = job.careerArea.toLowerCase();
    const locationLower = `${job.location} ${job.region}`.toLowerCase();
    const descLower = job.description.toLowerCase();
    const skillText = [
        ...job.skills.map((s) => s.name),
        ...job.credentials.map((c) => c.name),
    ].join(" ").toLowerCase();
    const jobSkillIds = new Set(job.skills.map((s) => s.skillId));

    let totalScore = 0;
    const signals = new Map<string, { label: string, weight: number }>();

    for (const search of searches) {
        const decay = timeDecayWeight(search.createdAt, now);

        if (search.query) {
            const phrase = search.query.trim().toLowerCase();
            const tokens = tokenizeSearchQuery(search.query);
            let queryPoints = 0;

            if (phrase.length >= 2 && titleLower.includes(phrase)) {
                queryPoints += SIGNAL_WEIGHTS.titlePhrase;
            }
            for (const token of tokens) {
                if (titleLower.includes(token)) queryPoints += SIGNAL_WEIGHTS.titleToken;
                if (orgLower.includes(token)) queryPoints += SIGNAL_WEIGHTS.orgToken;
                if (skillText.includes(token)) queryPoints += SIGNAL_WEIGHTS.skillToken;
                if (areaLower.includes(token)) queryPoints += SIGNAL_WEIGHTS.areaToken;
                if (locationLower.includes(token)) queryPoints += SIGNAL_WEIGHTS.locationToken;
                if (descLower.includes(token)) queryPoints += SIGNAL_WEIGHTS.descToken;
            }
            if (queryPoints > 0) {
                const contribution = queryPoints * decay;
                totalScore += contribution;
                addSignal(signals, `q:${phrase}`, `“${search.query.trim()}”`, contribution);
            }
        }

        if (search.skillId !== null && jobSkillIds.has(search.skillId)) {
            const contribution = SIGNAL_WEIGHTS.skillFilter * decay;
            totalScore += contribution;
            const skillLabel = skillNames.get(search.skillId)
                ?? job.skills.find((s) => s.skillId === search.skillId)?.name
                ?? "selected skill";
            addSignal(signals, `skill:${search.skillId}`, skillLabel, contribution);
        }

        if (search.careerArea && job.careerArea === search.careerArea) {
            const contribution = SIGNAL_WEIGHTS.areaFilter * decay;
            totalScore += contribution;
            addSignal(signals, `area:${search.careerArea}`, search.careerArea, contribution);
        }

        if (search.region && job.region === search.region) {
            const contribution = SIGNAL_WEIGHTS.regionFilter * decay;
            totalScore += contribution;
            addSignal(signals, `region:${search.region}`, search.region, contribution);
        }

        if (search.jobType && job.jobType === search.jobType) {
            const contribution = SIGNAL_WEIGHTS.jobTypeFilter * decay;
            totalScore += contribution;
            const label = JOB_TYPES[search.jobType as keyof typeof JOB_TYPES] ?? search.jobType;
            addSignal(signals, `type:${search.jobType}`, label, contribution);
        }

        if (search.workMode && job.workMode === search.workMode) {
            const contribution = SIGNAL_WEIGHTS.workModeFilter * decay;
            totalScore += contribution;
            const label = WORK_MODES[search.workMode as keyof typeof WORK_MODES] ?? search.workMode;
            addSignal(signals, `mode:${search.workMode}`, label, contribution);
        }
    }

    const matchedSignals = Array.from(signals.values())
        .sort((a, b) => b.weight - a.weight || a.label.localeCompare(b.label))
        .slice(0, 2)
        .map((item) => item.label);

    const reason = matchedSignals.length > 0
        ? `Matches your recent search: ${matchedSignals.join(" · ")}`
        : "";

    return {
        searchScore: Math.round(totalScore * 1000) / 1000,
        reason,
        matchedSignals,
    };
};

export const recommendFromSearches = (
    candidates: readonly SearchCandidateJob[],
    searches: readonly IJobSearch[],
    options: {
        viewerId?: number,
        skillNames?: ReadonlyMap<number, string>,
        limit?: number,
        now?: Date,
    } = {},
): SearchRecommendation[] => {
    if (searches.length === 0 || candidates.length === 0) return [];
    const {
        viewerId,
        skillNames = new Map<number, string>(),
        limit = DEFAULT_SEARCH_REC_LIMIT,
        now = new Date(),
    } = options;

    const scored = candidates
        .filter(({ job }) => viewerId === undefined || job.posterId !== viewerId)
        .map((entry) => ({
            ...entry,
            ...scoreJobAgainstSearches(entry.job, searches, skillNames, now),
        }))
        .filter((entry) => entry.searchScore > 0);

    scored.sort((a, b) => {
        if (Math.abs(b.searchScore - a.searchScore) > SCORE_EPSILON) return b.searchScore - a.searchScore;
        return compareMatches(a, b);
    });

    return scored.slice(0, limit).map(({ job, match, searchScore, reason, matchedSignals }) => ({
        job,
        match,
        searchScore,
        reason,
        matchedSignals,
    }));
};
