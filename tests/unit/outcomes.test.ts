import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "@/lib/csv";
import { buildGapReport, jobsInScope } from "@/lib/gap-report";
import { scoreMatch, type CandidateProfile, type JobRequirements } from "@/lib/matching";
import { MIN_GROUP, distribution, employmentCsv, employmentReport, masked, statusDistribution } from "@/lib/outcomes";
import type { GraduateRow } from "@/models/outcomes.model";

const candidate = (over: Partial<CandidateProfile> = {}): CandidateProfile => ({
    skills: new Map(), credentials: new Set(), credentialsKnown: true, experienceKnown: true, yearsByArea: new Map(), interests: [], regions: [], ...over,
});
const req = (over: Partial<JobRequirements> = {}): JobRequirements => ({ careerArea: "Accounting & Finance", region: "Bulacan", minYears: 0, skills: [], credentials: [], ...over });
const entry = (id: number, requirements: JobRequirements) => ({ job: { id, careerArea: requirements.careerArea }, title: `Job ${id}`, requirements });

describe("gap report across jobs", () => {
    const bookkeeping = { skillId: 1, name: "Bookkeeping", level: 2 as const, essential: true };
    const excel = { skillId: 2, name: "Spreadsheets", level: 2 as const, essential: false };
    const cpa = { credentialId: 7, name: "CPA licence", mandatory: true };
    const jobs = [
        entry(1, req({ skills: [bookkeeping, excel], credentials: [cpa] })),
        entry(2, req({ skills: [bookkeeping] })),
        entry(3, req({ skills: [excel], credentials: [cpa] })),
    ];
    const person = candidate({ skills: new Map([[2, 1]]) });   // spreadsheets at Basic only

    it("orders gaps by jobs unblocked, then the rise in the average match, then how many jobs need it", () => {
        const report = buildGapReport(person, jobs, { skills: 50, cred: 20, exp: 20, pref: 10 });
        expect(report.rows.map((row) => row.label)).toEqual(["CPA licence", "Bookkeeping", "Spreadsheets"]);
        expect(report.rows[0]).toMatchObject({ type: "Required credential", jobs: 2, unblocks: 2 });
        expect(report.rows[1]).toMatchObject({ type: "Essential skill", jobs: 2, unblocks: 0, need: 2 });
    });

    it("gives exact gains: closing every gap of a job brings that job's score to its maximum", () => {
        const weights = { skills: 50, cred: 20, exp: 20, pref: 10 };
        const report = buildGapReport(person, jobs, weights);
        const after = buildGapReport(candidate({ skills: new Map([[1, 2], [2, 2]]), credentials: new Set([7]) }), jobs, weights);
        expect(after.rows).toEqual([]);
        // the average after closing the top three equals the average of the fully met profile
        expect(report.averageAfterTop3).toBe(after.averageNow);
        expect(report.averageNow).toBeLessThan(report.averageAfterTop3);
    });

    it("compares a graduate with the jobs in their interests, else with their best matches", () => {
        const weights = { skills: 50, cred: 20, exp: 20, pref: 10 };
        const open = [...jobs, entry(4, req({ careerArea: "Healthcare & Nursing" }))];
        expect(jobsInScope(candidate({ interests: ["Healthcare & Nursing"] }), open, weights).map((e) => e.job.id)).toEqual([4]);
        expect(jobsInScope(candidate(), open, weights)).toHaveLength(4);
        expect(jobsInScope(candidate(), open, weights, "Accounting & Finance").map((e) => e.job.id)).toEqual([1, 2, 3]);
        expect(scoreMatch(candidate(), req()).score).toBeGreaterThanOrEqual(0);
    });
});

describe("graduate outcome reports", () => {
    const rows = (spec: [program: string, year: number, status: string | null, n: number][]): GraduateRow[] => {
        let id = 0;
        return spec.flatMap(([program, gradYear, employmentStatus, n]) => Array.from({ length: n }, () => ({ id: ++id, program, gradYear, employmentStatus })));
    };

    it("works out employment rates per batch and program, hiding groups with fewer than 5 answers", () => {
        const graduates = rows([
            ["BS Nursing", 2023, "Employed, relevant field", 4], ["BS Nursing", 2023, "Seeking employment", 2],
            ["BS Accountancy", 2024, "Self-employed", 2], ["BS Accountancy", 2024, null, 1],
        ]);
        const report = employmentReport(graduates);
        expect(report.overall).toMatchObject({ graduates: 9, answered: 8, employed: 6, related: 4, hidden: false });
        expect(report.byBatch.map((g) => [g.label, g.hidden])).toEqual([["2024", true], ["2023", false]]);
        expect(report.byProgram.find((g) => g.label === "BS Nursing")).toMatchObject({ answered: 6, employed: 4, related: 4 });

        const csv = employmentCsv(graduates);
        expect(csv).toContain("Batch,2023,6,67,67");
        expect(csv).not.toContain("2024");
    });

    it("masks counts under 5 in distributions", () => {
        const graduates = rows([["BS Nursing", 2023, "Seeking employment", 6], ["BS Psychology", 2023, "Seeking employment", 2]]);
        expect(distribution(graduates, (row) => row.program!)).toEqual([{ label: "BS Nursing", count: 6 }, { label: "BS Psychology", count: null }]);
        expect(statusDistribution(graduates)).toEqual([{ label: "Seeking employment", count: 8 }]);
        expect(masked(0)).toBe(0);
        expect(masked(MIN_GROUP - 1)).toBeNull();
    });

    it("writes safe CSV cells", () => {
        expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
        expect(csvCell('He said "hi", then left')).toBe('"He said ""hi"", then left"');
        expect(toCsv([["a", 1], [null, "b"]])).toBe("a,1\r\n,b\r\n");
    });
});
