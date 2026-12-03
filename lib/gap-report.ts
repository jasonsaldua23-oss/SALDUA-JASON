// The gap report: what to work on next across a group of jobs, not only one (from skillbridge-v2/src/GapReport.php).
// For every requirement a graduate does not meet in those jobs it shows
//   - how many of the jobs list it,
//   - how many jobs it unblocks: jobs where it is the only missing required credential (such jobs rank last),
//   - how much the average match would rise if it were met.
// Gaps are ordered by jobs unblocked, then the rise in the average match, then how many jobs need it.
// A match score is a weighted sum, so these gains are exact; the report never changes how scores are worked out.
import { compareMatches, scoreMatch, type CandidateProfile, type JobRequirements, type MatchItem, type MatchResult, type MatchWeights } from "@/lib/matching";

export const BEST_MATCHES = 10;     // with no career interests, the report compares a graduate with their best matches
export const TOP_GAPS = 5;          // what "priority gaps" means in the faculty report

export type GapType = "Required credential" | "Essential skill" | "Preferred credential" | "Preferred skill" | "Experience";
const TYPE_RANK: Record<GapType, number> = { "Required credential": 1, "Essential skill": 2, "Preferred credential": 3, "Preferred skill": 4, "Experience": 5 };

const typeOf = (item: MatchItem): GapType =>
    item.kind === "credential" ? (item.mandatory ? "Required credential" : "Preferred credential")
        : item.kind === "skill" ? (item.tag === "Essential" ? "Essential skill" : "Preferred skill")
            : "Experience";

export type GapRow = {
    key: string,
    kind: MatchItem["kind"],
    refId: number | null,
    label: string,
    type: GapType,          // the most important way any of the jobs lists it
    jobs: number,           // jobs that list it and where it is not met
    unblocks: number,       // jobs where it is the only missing required credential
    averageGain: number,    // points the average match rises once it is met
    need: number,           // highest level (skills) or years (experience) any of the jobs asks for
};

export type GapJob<J> = { job: J, title: string, match: MatchResult };

export type GapReport<J> = {
    jobs: GapJob<J>[],
    rows: GapRow[],
    averageNow: number,          // average match over the jobs today
    averageAfterTop3: number,    // the same once the first three gaps are met
    unknowns: string[],          // parts of the profile the jobs could not be checked against yet
};

// the unrounded score, so gains add up exactly
const rawScore = (match: MatchResult) => match.parts.reduce((sum, part) => sum + part.points * part.earned, 0);

const round1 = (value: number) => Math.round(value * 10) / 10;

export const buildGapReport = <J extends { careerArea: string }>(
    candidate: CandidateProfile,
    jobs: { job: J, title: string, requirements: JobRequirements }[],
    weights: MatchWeights,
): GapReport<J> => {
    const evaluated: GapJob<J>[] = jobs
        .map(({ job, title, requirements }) => ({ job, title, match: scoreMatch(candidate, requirements, weights) }))
        .sort(compareMatches);
    if (evaluated.length === 0) return { jobs: [], rows: [], averageNow: 0, averageAfterTop3: 0, unknowns: [] };

    const rows = new Map<string, GapRow & { gainSum: number }>();
    for (const { match } of evaluated) {
        const missingRequired = match.gaps.filter((gap) => gap.mandatory);
        for (const gap of match.gaps) {
            const key = gap.kind === "experience" ? `experience:${gap.key.split(":")[1]}` : gap.key;
            const type = typeOf(gap);
            const row = rows.get(key) ?? {
                key, kind: gap.kind, refId: gap.refId, type,
                label: gap.kind === "experience" ? `Experience in ${gap.key.split(":")[1]}` : gap.label,
                jobs: 0, unblocks: 0, averageGain: 0, need: 0, gainSum: 0,
            };
            row.jobs++;
            row.gainSum += gap.gain;
            row.need = Math.max(row.need, gap.need);
            if (TYPE_RANK[type] < TYPE_RANK[row.type]) row.type = type;
            if (gap.mandatory && missingRequired.length === 1) row.unblocks++;
            rows.set(key, row);
        }
    }

    const sorted = Array.from(rows.values())
        .map(({ gainSum, ...row }) => ({ ...row, averageGain: round1(gainSum / evaluated.length) }))
        .sort((a, b) => b.unblocks - a.unblocks || b.averageGain - a.averageGain || b.jobs - a.jobs
            || TYPE_RANK[a.type] - TYPE_RANK[b.type] || a.label.localeCompare(b.label));

    const top3 = new Set(sorted.slice(0, 3).map((row) => row.key));
    const keyOf = (gap: MatchItem) => (gap.kind === "experience" ? `experience:${gap.key.split(":")[1]}` : gap.key);
    const averageNow = evaluated.reduce((sum, { match }) => sum + rawScore(match), 0) / evaluated.length;
    const averageAfterTop3 = evaluated.reduce((sum, { match }) =>
        sum + Math.min(100, rawScore(match) + match.gaps.filter((gap) => top3.has(keyOf(gap))).reduce((g, gap) => g + gap.gain, 0)), 0) / evaluated.length;

    const unknowns = Array.from(new Set(evaluated.flatMap(({ match }) => match.unknowns.map((item) => item.detail))));
    return { jobs: evaluated, rows: sorted, averageNow: Math.round(averageNow), averageAfterTop3: Math.round(averageAfterTop3), unknowns };
}

// Which jobs a graduate's report compares them with: open jobs in their career interests; with no interests (or no
// such jobs), their best matches.
export const jobsInScope = <J extends { careerArea: string }>(
    candidate: CandidateProfile,
    open: { job: J, title: string, requirements: JobRequirements }[],
    weights: MatchWeights,
    area?: string,
) => {
    if (area) return open.filter(({ job }) => job.careerArea === area);
    const inInterests = open.filter(({ job }) => candidate.interests.includes(job.careerArea));
    if (inInterests.length > 0) return inInterests;
    return open
        .map((entry) => ({ entry, title: entry.title, match: scoreMatch(candidate, entry.requirements, weights) }))
        .sort(compareMatches)
        .slice(0, BEST_MATCHES)
        .map(({ entry }) => entry);
}
