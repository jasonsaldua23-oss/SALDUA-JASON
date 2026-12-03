// Explained job matching: the Skillbridge 2.0 proposal's documented, rules-based method (skillbridge-v2/src/Matcher.php).
//  - Four parts, weighted skills 50 / credentials 20 / experience 20 / preferences 10 (admin can change the weights).
//  - Essential skills weigh 2, preferred 1. A lower level earns partial credit (Basic toward Working is half).
//  - Required credentials are reported separately: a high score never hides a missing licence, and such jobs rank lower.
//  - Missing information is "unknown", scored as zero, and the best case if it were confirmed is reported ("up to").
//  - Experience counts only work in the job's own career area (overlapping jobs once, a current job up to this month).
//  - A part the job does not ask for (no credentials, no minimum experience) is left out and the other weights are rescaled to 100.
//  - The score is alignment with stated requirements, not a probability of being hired.
import { DEFAULT_MATCH_WEIGHTS, SKILL_LEVELS, type SkillLevel } from "@/lib/constants";
import { currentMonth } from "@/lib/months";

export type MatchStatus = "met" | "unmet" | "unknown";
export type MatchWeights = { skills: number, cred: number, exp: number, pref: number };

export type CandidateProfile = {
    skills: Map<number, SkillLevel>,          // skill id -> level held
    credentials: Set<number>,                 // credential ids held
    credentialsKnown: boolean,                // listed some, or said "none yet"
    experienceKnown: boolean,                 // listed some, or said "none yet"
    yearsByArea: Map<string, number>,
    interests: string[],
    regions: string[],
};

export type JobRequirements = {
    careerArea: string,
    region: string,
    minYears: number,
    skills: { skillId: number, name: string, level: SkillLevel, essential: boolean }[],
    credentials: { credentialId: number, name: string, mandatory: boolean }[],
};

export type MatchItem = {
    key: string,
    kind: "skill" | "credential" | "experience" | "preference",
    label: string,
    tag: string,
    status: MatchStatus,
    detail: string,
    mandatory: boolean,
    rank: number,              // gap order: required credential, essential skill, preferred credential, preferred skill, experience
    refId: number | null,      // skill or credential id
    need: number,              // level, or years
    have: number,
    gain: number,              // points the score would rise if this item were fully met
};

export type MatchPart = {
    key: "skills" | "credentials" | "experience" | "preferences",
    label: string,
    points: number,            // this part's share of 100 after rescaling
    earned: number,            // 0..1 already met
    possible: number,          // 0..1 that could be met once unknowns are confirmed
    items: MatchItem[],
};

export type MatchResult = {
    score: number,
    upTo: number,
    parts: MatchPart[],
    missingRequired: string[],     // required credentials known to be missing
    unknownRequired: string[],     // required credentials not filled in yet
    gaps: MatchItem[],             // unmet requirements, most important first
    unknowns: MatchItem[],
    summary: string,
};

const years = (value: number) => (Math.round(value * 10) / 10).toString();

export const scoreMatch = (profile: CandidateProfile, job: JobRequirements, weights: MatchWeights = DEFAULT_MATCH_WEIGHTS): MatchResult => {
    type RawPart = { key: MatchPart["key"], label: string, raw: number, got: number, up: number, max: number, items: (Omit<MatchItem, "gain"> & { w: number, e: number })[] };
    const parts: RawPart[] = [];

    // skills
    if (job.skills.length > 0) {
        const items: RawPart["items"] = [];
        let got = 0, up = 0, max = 0;
        for (const req of job.skills) {
            const w = req.essential ? 2 : 1;
            const have = profile.skills.get(req.skillId);
            let status: MatchStatus, detail: string, e = 0, u = 0;
            if (profile.skills.size === 0) { status = "unknown"; detail = "Your skills section is empty."; u = w; }
            else if (!have) { status = "unmet"; detail = `Not in your profile. Needs ${SKILL_LEVELS[req.level]}.`; }
            else {
                e = u = Math.min(1, have / req.level) * w;
                status = have >= req.level ? "met" : "unmet";
                detail = status === "met" ? `${SKILL_LEVELS[have]} (needs ${SKILL_LEVELS[req.level]})` : `${SKILL_LEVELS[have]}, needs ${SKILL_LEVELS[req.level]}`;
            }
            max += w; got += e; up += u;
            items.push({ key: `skill:${req.skillId}`, kind: "skill", label: req.name, tag: req.essential ? "Essential" : "Preferred", status, detail,
                mandatory: false, rank: req.essential ? 2 : 4, refId: req.skillId, need: req.level, have: have ?? 0, w, e });
        }
        parts.push({ key: "skills", label: "Skills", raw: weights.skills, got, up, max, items });
    }

    // credentials
    if (job.credentials.length > 0) {
        const items: RawPart["items"] = [];
        let got = 0, up = 0, max = 0;
        const known = profile.credentialsKnown || profile.credentials.size > 0;
        for (const req of job.credentials) {
            const w = req.mandatory ? 2 : 1;
            let status: MatchStatus, detail: string, e = 0, u = 0;
            if (!known) { status = "unknown"; detail = "Certificates section not filled in yet."; u = w; }
            else if (!profile.credentials.has(req.credentialId)) { status = "unmet"; detail = "Not held."; }
            else { status = "met"; detail = "Held."; e = u = w; }
            max += w; got += e; up += u;
            items.push({ key: `credential:${req.credentialId}`, kind: "credential", label: req.name, tag: req.mandatory ? "Required" : "Preferred", status, detail,
                mandatory: req.mandatory, rank: req.mandatory ? 1 : 3, refId: req.credentialId, need: 1, have: profile.credentials.has(req.credentialId) ? 1 : 0, w, e });
        }
        parts.push({ key: "credentials", label: "Credentials", raw: weights.cred, got, up, max, items });
    }

    // experience in the job's own career area
    if (job.minYears > 0) {
        const have = profile.yearsByArea.get(job.careerArea) ?? 0;
        let status: MatchStatus, detail: string, e: number, u: number;
        if (!profile.experienceKnown) { status = "unknown"; detail = "Work history not added yet."; e = 0; u = 1; }
        else {
            e = u = Math.min(1, have / job.minYears);
            status = have >= job.minYears ? "met" : "unmet";
            detail = `${years(have)} year(s) in ${job.careerArea} in your work history`;
        }
        parts.push({ key: "experience", label: "Experience", raw: weights.exp, got: e, up: u, max: 1, items: [{
            key: `experience:${job.careerArea}`, kind: "experience", label: `${years(job.minYears)}+ year(s) in ${job.careerArea}`, tag: "Required",
            status, detail, mandatory: false, rank: 5, refId: null, need: job.minYears, have, w: 1, e,
        }] });
    }

    // preferences: career area 70%, location 30%
    {
        const areaUnknown = profile.interests.length === 0, regionUnknown = profile.regions.length === 0;
        const areaMet = profile.interests.includes(job.careerArea), regionMet = profile.regions.includes(job.region);
        const got = (areaMet ? 0.7 : 0) + (regionMet ? 0.3 : 0);
        const up = got + (areaUnknown ? 0.7 : 0) + (regionUnknown ? 0.3 : 0);
        parts.push({ key: "preferences", label: "Preferences", raw: weights.pref, got, up, max: 1, items: [
            { key: "preference:area", kind: "preference", label: `Career area: ${job.careerArea}`, tag: "70% of this part",
                status: areaUnknown ? "unknown" : areaMet ? "met" : "unmet",
                detail: areaUnknown ? "No career interests chosen." : areaMet ? "Matches your interests." : "Outside your chosen interests.",
                mandatory: false, rank: 6, refId: null, need: 1, have: areaMet ? 1 : 0, w: 0.7, e: areaMet ? 0.7 : 0 },
            { key: "preference:region", kind: "preference", label: `Location: ${job.region}`, tag: "30% of this part",
                status: regionUnknown ? "unknown" : regionMet ? "met" : "unmet",
                detail: regionUnknown ? "No preferred locations chosen." : regionMet ? "Matches where you want to work." : "Outside where you want to work.",
                mandatory: false, rank: 6, refId: null, need: 1, have: regionMet ? 1 : 0, w: 0.3, e: regionMet ? 0.3 : 0 },
        ] });
    }

    // rescale the parts present to 100
    const totalRaw = parts.reduce((sum, part) => sum + part.raw, 0) || 1;
    let score = 0, upTo = 0;
    const finished: MatchPart[] = parts.map((part) => {
        const points = (part.raw / totalRaw) * 100;
        const earned = part.max ? part.got / part.max : 0;
        const possible = part.max ? part.up / part.max : 0;
        score += points * earned;
        upTo += points * possible;
        return {
            key: part.key, label: part.label, points, earned, possible,
            items: part.items.map(({ w, e, ...item }) => ({ ...item, gain: part.max ? (points * (w - e)) / part.max : 0 })),
        };
    });

    const all = finished.flatMap((part) => part.items);
    const required = all.filter((item) => item.mandatory);
    const skills = all.filter((item) => item.kind === "skill");
    const metSkills = skills.filter((item) => item.status === "met").length;
    const missingRequired = required.filter((item) => item.status === "unmet").map((item) => item.label);

    return {
        score: Math.round(score),
        upTo: Math.round(upTo),
        parts: finished,
        missingRequired,
        unknownRequired: required.filter((item) => item.status === "unknown").map((item) => item.label),
        gaps: all.filter((item) => item.status === "unmet" && item.kind !== "preference").sort((a, b) => a.rank - b.rank || b.gain - a.gain),
        unknowns: all.filter((item) => item.status === "unknown" && item.kind !== "preference"),
        summary: missingRequired.length
            ? `Missing a required credential: ${missingRequired[0]}`
            : skills.length ? `Matches ${metSkills} of ${skills.length} listed skill${skills.length === 1 ? "" : "s"}` : "No skills listed for this job",
    };
}

// jobs whose required credentials are met first, then by score, then by the best case, then by title
export const compareMatches = <T extends { match: MatchResult, title: string }>(a: T, b: T) =>
    Number(a.match.missingRequired.length > 0) - Number(b.match.missingRequired.length > 0)
    || b.match.score - a.match.score
    || b.match.upTo - a.match.upTo
    || a.title.localeCompare(b.title);

// ---------- years of experience per career area ----------

const monthIndex = (month: string) => {
    const [year, m] = month.split("-").map(Number);
    return year * 12 + (m - 1);
}

// overlapping jobs count once; a current job runs to this month
export const yearsByArea = (experience: { careerArea: string, startMonth: string, endMonth: string | null }[], now = new Date()) => {
    const byArea = new Map<string, [number, number][]>();
    for (const job of experience) {
        const interval: [number, number] = [monthIndex(job.startMonth), monthIndex(job.endMonth ?? currentMonth(now))];
        if (interval[1] < interval[0]) continue;
        byArea.set(job.careerArea, [...(byArea.get(job.careerArea) ?? []), interval]);
    }
    const result = new Map<string, number>();
    for (const [area, intervals] of Array.from(byArea.entries())) {
        intervals.sort((a, b) => a[0] - b[0]);
        let months = 0, [start, end] = intervals[0];
        for (const [s, e] of intervals.slice(1)) {
            if (s <= end + 1) end = Math.max(end, e);
            else { months += end - start + 1; [start, end] = [s, e]; }
        }
        months += end - start + 1;
        result.set(area, months / 12);
    }
    return result;
}
