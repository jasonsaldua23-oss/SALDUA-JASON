import { beforeAll, describe, expect, it } from "vitest";
import { seedCatalogue } from "@/lib/catalogue";
import { scalar } from "@/lib/db";
import { rankedJobsFor, searchBasedJobsFor } from "@/lib/jobs";
import type { MatchResult } from "@/lib/matching";
import { collectMyData } from "@/lib/my-data";
import {
    SEARCH_HALF_LIFE_DAYS, recommendFromSearches, timeDecayWeight, tokenizeSearchQuery, type SearchCandidateJob,
} from "@/lib/search-recommendations";
import { createJob, type IJob, type JobInput } from "@/models/job.model";
import { MAX_JOB_SEARCHES, clearJobSearches, listRecentJobSearches, recordJobSearch, type IJobSearch } from "@/models/jobSearch.model";
import { findUserById } from "@/models/user.model";
import { makeAlumni } from "./helpers";

const skillIdOf = async (name: string) => (await scalar<number>("SELECT id FROM skills WHERE name = $1", [name]))!;

const stubMatch = (score: number): MatchResult => ({
    score,
    upTo: 100,
    summary: `Score ${score}%`,
    missingRequired: [],
    unknownRequired: [],
    gaps: [],
    unknowns: [],
    parts: [],
});

const stubJob = (id: number, overrides: Partial<IJob> = {}): IJob => ({
    id,
    posterId: 999,
    orgName: "Bulacan Precision Works",
    title: "CNC Machine Operator",
    description: "Operate lathes and inspect finished parts.",
    careerArea: "Manufacturing & Production",
    region: "Bulacan",
    location: "Malolos, Bulacan",
    workMode: "onsite",
    jobType: "full_time",
    minYears: 0,
    salary: "",
    closesOn: null,
    status: "open",
    hiddenAt: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    poster: { slug: "employer", firstName: "Elena", lastName: "Cruz", role: "employer", photoFileId: null },
    skills: [{ skillId: 10, name: "Machine operation", level: 2, essential: true }],
    credentials: [],
    ...overrides,
});

const stubSearch = (id: number, overrides: Partial<IJobSearch> = {}): IJobSearch => ({
    id,
    userId: 1,
    query: "",
    careerArea: "",
    region: "",
    jobType: "",
    workMode: "",
    skillId: null,
    createdAt: "2026-12-03T00:00:00.000Z",
    ...overrides,
});

beforeAll(async () => { await seedCatalogue(); });

describe("search-based content filtering with time decay", () => {
    it("tokenizes queries cleanly, removing stop words and duplicates", () => {
        expect(tokenizeSearchQuery("  Welder   for   C++ and welder jobs ")).toEqual(["welder", "c++"]);
        expect(tokenizeSearchQuery("   ")).toEqual([]);
        expect(tokenizeSearchQuery("IT")).toEqual(["it"]);
    });

    it("applies exponential time decay using the 14-day half-life", () => {
        const now = new Date("2026-12-15T00:00:00.000Z");
        expect(timeDecayWeight("2026-12-15T00:00:00.000Z", now)).toBeCloseTo(1, 5);
        expect(timeDecayWeight("2026-12-01T00:00:00.000Z", now, SEARCH_HALF_LIFE_DAYS)).toBeCloseTo(0.5, 5);
        expect(timeDecayWeight("2026-11-17T00:00:00.000Z", now, SEARCH_HALF_LIFE_DAYS)).toBeCloseTo(0.25, 5);
    });

    it("weights newer searches higher than identical older searches", () => {
        const now = new Date("2026-12-15T00:00:00.000Z");
        const welderJob = stubJob(1, { title: "SMAW Welder", careerArea: "Manufacturing & Production", region: "Bulacan" });
        const nurseJob = stubJob(2, { title: "Staff Nurse", careerArea: "Health & Nursing", region: "Metro Manila", skills: [] });
        const candidates: SearchCandidateJob[] = [
            { job: welderJob, title: welderJob.title, match: stubMatch(60) },
            { job: nurseJob, title: nurseJob.title, match: stubMatch(60) },
        ];
        const searches: IJobSearch[] = [
            stubSearch(1, { query: "nurse", createdAt: "2026-12-15T00:00:00.000Z" }),
            stubSearch(2, { query: "welder", createdAt: "2026-11-17T00:00:00.000Z" }),
        ];

        const recs = recommendFromSearches(candidates, searches, { now });
        expect(recs.map((r) => r.job.id)).toEqual([2, 1]);
        expect(recs[0].searchScore).toBeGreaterThan(recs[1].searchScore * 3);
        expect(recs[0].reason).toContain("nurse");
    });

    it("combines keyword and filter matches, breaks ties with profile match score, and excludes viewer's own posts", () => {
        const now = new Date("2026-12-15T00:00:00.000Z");
        const ownJob = stubJob(1, { posterId: 42, title: "Junior Bookkeeper", region: "Pampanga", skills: [{ skillId: 7, name: "Bookkeeping", level: 2, essential: true }] });
        const strongProfileJob = stubJob(2, { title: "Junior Bookkeeper", region: "Pampanga", skills: [{ skillId: 7, name: "Bookkeeping", level: 2, essential: true }] });
        const weakerProfileJob = stubJob(3, { title: "Junior Bookkeeper", region: "Pampanga", skills: [{ skillId: 7, name: "Bookkeeping", level: 2, essential: true }] });
        const unrelatedJob = stubJob(4, { title: "Pastry Chef", careerArea: "Hospitality & Tourism", region: "Metro Manila", skills: [] });

        const candidates: SearchCandidateJob[] = [
            { job: ownJob, title: ownJob.title, match: stubMatch(95) },
            { job: weakerProfileJob, title: weakerProfileJob.title, match: stubMatch(55) },
            { job: strongProfileJob, title: strongProfileJob.title, match: stubMatch(88) },
            { job: unrelatedJob, title: unrelatedJob.title, match: stubMatch(99) },
        ];
        const searches: IJobSearch[] = [
            stubSearch(1, { query: "bookkeeper", region: "Pampanga", skillId: 7, createdAt: "2026-12-15T00:00:00.000Z" }),
        ];

        const recs = recommendFromSearches(candidates, searches, {
            viewerId: 42,
            skillNames: new Map([[7, "Bookkeeping"]]),
            now,
        });
        expect(recs.map((r) => r.job.id)).toEqual([2, 3]);
        expect(recs[0].match.score).toBe(88);
        expect(recs[0].reason).toMatch(/bookkeeper/i);
        expect(recs[0].reason).toContain("Bookkeeping");
    });
});

describe("job search history storage and privacy integration", () => {
    it("deduplicates consecutive reloads, caps history at 20 rows, supports clearing, and includes searches in data export", async () => {
        const alumni = await makeAlumni({ firstName: "Searcher" });
        const weldingSkill = await skillIdOf("Machine operation");

        // Empty filter is ignored
        expect(await recordJobSearch(alumni, {})).toBe(false);
        expect(await listRecentJobSearches(alumni)).toHaveLength(0);

        // Consecutive identical searches collapse into one row with refreshed timestamp
        expect(await recordJobSearch(alumni, { q: "  CNC   operator ", region: "Bulacan" }, "2026-12-01T08:00:00.000Z")).toBe(true);
        expect(await recordJobSearch(alumni, { q: "cnc operator", region: "Bulacan" }, "2026-12-01T09:00:00.000Z")).toBe(true);
        const afterReload = await listRecentJobSearches(alumni);
        expect(afterReload).toHaveLength(1);
        expect(afterReload[0].createdAt).toBe("2026-12-01T09:00:00.000Z");

        // Recording more than MAX_JOB_SEARCHES distinct queries prunes the oldest rows
        for (let i = 1; i <= MAX_JOB_SEARCHES + 5; i++) {
            const iso = new Date(Date.UTC(2026, 11, 2, 0, i)).toISOString();
            await recordJobSearch(alumni, { q: `query-${i}`, skillId: i === MAX_JOB_SEARCHES + 5 ? weldingSkill : undefined }, iso);
        }
        const capped = await listRecentJobSearches(alumni, 50);
        expect(capped).toHaveLength(MAX_JOB_SEARCHES);
        expect(capped[0].query).toBe(`query-${MAX_JOB_SEARCHES + 5}`);
        expect(capped[0].skillId).toBe(weldingSkill);

        // Included in Data Privacy Act export
        const exported = await collectMyData((await findUserById(alumni))!);
        expect(exported.jobSearches).toHaveLength(MAX_JOB_SEARCHES);
        expect(exported.jobSearches[0]).toMatchObject({
            query: `query-${MAX_JOB_SEARCHES + 5}`,
            skill: "Machine operation",
        });

        // Clearing removes all history for this user
        expect(await clearJobSearches(alumni)).toBe(MAX_JOB_SEARCHES);
        expect(await listRecentJobSearches(alumni)).toHaveLength(0);
    });

    it("surfaces matching open jobs via searchBasedJobsFor while keeping original match scores untouched", async () => {
        const poster = await makeAlumni();
        const seeker = await makeAlumni();
        const tag = `SrchRec${Date.now().toString(36)}`;
        const skillId = await skillIdOf("Computer networking");
        const baseJob: JobInput = {
            orgName: "Central Tech", title: `${tag} Network Technician`, description: "Maintain campus switches and routers.",
            careerArea: "Computing & IT", region: "Pampanga", location: "San Fernando, Pampanga", workMode: "onsite", jobType: "full_time",
            minYears: 0, salary: "", closesOn: null,
            skills: [{ skillId, level: 2, essential: true }], credentials: [],
        };
        const targetId = await createJob(poster, baseJob);
        await createJob(poster, {
            ...baseJob,
            title: `${tag} Line Cook`,
            description: "Prepare meals for hotel guests.",
            careerArea: "Hospitality & Tourism",
            region: "Metro Manila",
            skills: [],
        });

        await recordJobSearch(seeker, { q: `${tag} network`, region: "Pampanga" });
        const ranked = await rankedJobsFor(seeker);
        const targetRanked = ranked.find((r) => r.job.id === targetId)!;
        const recs = await searchBasedJobsFor(seeker, ranked, new Map([[skillId, "Computer networking"]]));

        expect(recs.length).toBeGreaterThan(0);
        expect(recs[0].job.id).toBe(targetId);
        expect(recs[0].match.score).toBe(targetRanked.match.score);
        expect(recs[0].reason).toContain(`${tag} network`);
    });
});
