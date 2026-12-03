import { describe, expect, it } from "vitest";
import { compareMatches, scoreMatch, yearsByArea, type CandidateProfile, type JobRequirements } from "@/lib/matching";

const candidate = (overrides: Partial<CandidateProfile> = {}): CandidateProfile => ({
    skills: new Map(), credentials: new Set(), credentialsKnown: false, experienceKnown: false, yearsByArea: new Map(),
    interests: [], regions: [], ...overrides,
});

const NETWORKING = 1, HARDWARE = 2, CSS_NC2 = 10;

// the worked example on the landing page
const networkTechnician: JobRequirements = {
    careerArea: "Computing & IT", region: "Metro Manila", minYears: 1,
    skills: [
        { skillId: NETWORKING, name: "Computer networking", level: 2, essential: true },
        { skillId: HARDWARE, name: "Hardware troubleshooting and repair", level: 1, essential: false },
    ],
    credentials: [{ credentialId: CSS_NC2, name: "TESDA NC II, Computer Systems Servicing", mandatory: true }],
};

describe("match score (hand-worked examples from the proposal's rules)", () => {
    it("scores the landing page example 57, up to 77, and flags the missing required credential", () => {
        const result = scoreMatch(candidate({
            skills: new Map([[NETWORKING, 2], [HARDWARE, 1]]),
            credentialsKnown: true,
            interests: ["Computing & IT"], regions: ["Bulacan"],
        }), networkTechnician);
        // skills 3/3 of weight -> 50; credential 0/20; experience unknown 0 (up to 20); preferences area 7 of 10
        expect(result.score).toBe(57);
        expect(result.upTo).toBe(77);
        expect(result.missingRequired).toEqual(["TESDA NC II, Computer Systems Servicing"]);
        expect(result.summary).toBe("Missing a required credential: TESDA NC II, Computer Systems Servicing");
        expect(result.unknowns.map((item) => item.kind)).toEqual(["experience"]);
        expect(result.gaps[0]).toMatchObject({ label: "TESDA NC II, Computer Systems Servicing", gain: 20 });
    });

    it("gives half credit for Basic toward a Working requirement, and rescales when credentials and experience are not asked", () => {
        const job: JobRequirements = { careerArea: "Computing & IT", region: "Bulacan", minYears: 0, credentials: [],
            skills: [{ skillId: NETWORKING, name: "Computer networking", level: 2, essential: true }] };
        const result = scoreMatch(candidate({ skills: new Map([[NETWORKING, 1]]), interests: ["Computing & IT"], regions: ["Bulacan"] }), job);
        // parts present: skills 50 + preferences 10 -> rescaled to 83.3 + 16.7; skills half met -> 41.7 + 16.7 = 58
        expect(result.parts.map((part) => part.key)).toEqual(["skills", "preferences"]);
        expect(result.score).toBe(58);
        expect(result.gaps[0]).toMatchObject({ label: "Computer networking", status: "unmet", have: 1, need: 2 });
        expect(result.summary).toBe("Matches 0 of 1 listed skill");
    });

    it("treats an empty profile as unknown, not as a mismatch", () => {
        const result = scoreMatch(candidate(), networkTechnician);
        expect(result.score).toBe(0);
        expect(result.upTo).toBe(100);
        expect(result.missingRequired).toEqual([]);
        expect(result.unknownRequired).toEqual(["TESDA NC II, Computer Systems Servicing"]);
    });

    it("reaches 100 when everything is met", () => {
        const result = scoreMatch(candidate({
            skills: new Map([[NETWORKING, 3], [HARDWARE, 2]]), credentials: new Set([CSS_NC2]), credentialsKnown: true,
            experienceKnown: true, yearsByArea: new Map([["Computing & IT", 2]]), interests: ["Computing & IT"], regions: ["Metro Manila"],
        }), networkTechnician);
        expect(result).toMatchObject({ score: 100, upTo: 100, gaps: [], unknowns: [], summary: "Matches 2 of 2 listed skills" });
    });

    it("counts only experience in the job's own career area", () => {
        const result = scoreMatch(candidate({
            experienceKnown: true, yearsByArea: new Map([["Manufacturing & Production", 5], ["Computing & IT", 0.5]]),
        }), networkTechnician);
        const experience = result.parts.find((part) => part.key === "experience")!;
        expect(experience.earned).toBe(0.5);
        expect(experience.items[0].detail).toBe("0.5 year(s) in Computing & IT in your work history");
    });

    it("ranks jobs with a missing required credential last, even with a higher score", () => {
        const strong = { title: "B", match: { score: 90, upTo: 90, missingRequired: ["NC II"] } };
        const weaker = { title: "A", match: { score: 60, upTo: 60, missingRequired: [] } };
        const ranked = [strong, weaker].sort((a, b) => compareMatches(a as never, b as never));
        expect(ranked.map((job) => job.title)).toEqual(["A", "B"]);
    });
});

describe("years of experience per career area", () => {
    it("counts overlapping jobs once and runs a current job to this month", () => {
        const now = new Date(2025, 11, 15);
        const result = yearsByArea([
            { careerArea: "Computing & IT", startMonth: "2020-01", endMonth: "2020-12" },
            { careerArea: "Computing & IT", startMonth: "2020-07", endMonth: "2021-06" },
            { careerArea: "Other field", startMonth: "2022-01", endMonth: "2022-12" },
            { careerArea: "Manufacturing & Production", startMonth: "2025-01", endMonth: null },
        ], now);
        expect(result.get("Computing & IT")).toBe(1.5);
        expect(result.get("Manufacturing & Production")).toBe(1);
        expect(result.get("Other field")).toBe(1);
    });
});
