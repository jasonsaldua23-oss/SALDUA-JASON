import { beforeAll, describe, expect, it } from "vitest";
import { seedCatalogue } from "@/lib/catalogue";
import { run, scalar } from "@/lib/db";
import { matchFor } from "@/lib/jobs";
import { effortShare, planProgress, schedule } from "@/lib/planner";
import { createJob, getJob, loadCandidate } from "@/models/job.model";
import {
    addPlanItemToProfile, createPlan, deletePlan, findPlanForJob, getPlan, listPlans, reviewedResourceFinder, setPlanItemStatus, setPlanWeeklyHours,
} from "@/models/plan.model";
import { setNoneYet } from "@/models/profile.model";
import { setUserSkill } from "@/models/skill.model";
import { makeAlumni } from "./helpers";

const skill = async (name: string) => (await scalar<number>("SELECT id FROM skills WHERE name = $1", [name]))!;
const credential = async (name: string) => (await scalar<number>("SELECT id FROM credentials WHERE name = $1", [name]))!;

beforeAll(async () => { await seedCatalogue(); });

describe("planning rules", () => {
    it("needs only part of a course for a skill already held at a lower level", () => {
        expect(effortShare({ kind: "skill", have: 0, need: 2 })).toBe(1);
        expect(effortShare({ kind: "skill", have: 1, need: 2 })).toBe(0.5);
        expect(effortShare({ kind: "skill", have: 2, need: 3 })).toBeCloseTo(1 / 3);
        expect(effortShare({ kind: "credential", have: 0, need: 1 })).toBe(1);
    });

    it("runs study one after another at the weekly hours, skips take no time, experience runs alongside", () => {
        const items = schedule([
            { kind: "skill" as const, hours: 30, weeks: 1, status: "todo" as const },
            { kind: "credential" as const, hours: 40, weeks: 1, status: "skipped" as const },
            { kind: "skill" as const, hours: 12, weeks: 1, status: "done" as const },
            { kind: "experience" as const, hours: null, weeks: 26, status: "todo" as const },
        ], "2026-11-02", 6);
        expect(items.map((item) => [item.studyWeeks, item.due])).toEqual([
            [5, "2026-12-07"],      // 30 h at 6 h a week
            [7, null],              // skipped
            [2, "2026-12-21"],      // then 12 h more
            [26, "2027-05-03"],     // half a year of work, in parallel
        ]);
        expect(planProgress(items)).toEqual({ done: 1, total: 3, percent: 33 });
    });

    it("finds only reviewed resources", async () => {
        const plc = await skill("PLC programming");
        await run("INSERT INTO resources (kind, skill_id, title, hours, reviewed) VALUES ('skill', $1, 'Unreviewed PLC video', 5, 0)", [plc]);
        const finder = await reviewedResourceFinder();
        expect(finder({ kind: "skill", refId: plc })?.title).toBe("PLC programming fundamentals");
        expect(finder({ kind: "experience", refId: null })?.kind).toBe("experience");
    });
});

describe("development plans", () => {
    const makeJob = async () => {
        const poster = await makeAlumni();
        const id = await createJob(poster, {
            orgName: "Bulacan Precision Works", title: "Maintenance Technician", description: "Preventive maintenance and electrical troubleshooting.",
            careerArea: "Maintenance & Facilities", region: "Bulacan", location: "", workMode: "onsite", jobType: "full_time", minYears: 1, salary: "", closesOn: null,
            skills: [{ skillId: await skill("PLC programming"), level: 2, essential: true }, { skillId: await skill("Preventive maintenance"), level: 2, essential: true }],
            credentials: [{ name: "TESDA NC II, Electrical Installation and Maintenance", mandatory: true }],
        });
        return (await getJob(id))!;
    };

    it("turns a job's gaps into ordered steps with resources, once per job", async () => {
        const job = await makeJob();
        const me = await makeAlumni();
        await setUserSkill(me, await skill("PLC programming"), 1);
        await setUserSkill(me, await skill("Preventive maintenance"), 2);
        await setNoneYet(me, "certifications", true);
        await setNoneYet(me, "experience", true);

        const match = await matchFor(me, job);
        const planId = await createPlan(me, job, match.gaps, 8);
        expect(await createPlan(me, job, match.gaps, 8)).toBe(planId);
        expect(await findPlanForJob(me, job.id)).toBe(planId);

        const plan = (await getPlan(planId))!;
        expect(plan.title).toBe("Maintenance Technician · Bulacan Precision Works");
        // required credential first, then the essential skill, then experience
        expect(plan.items.map((item) => [item.kind, item.label])).toEqual([
            ["credential", "TESDA NC II, Electrical Installation and Maintenance"],
            ["skill", "PLC programming"],
            ["experience", "1+ year(s) in Maintenance & Facilities"],
        ]);
        const plc = plan.items[1];
        expect(plc.resource?.title).toBe("PLC programming fundamentals");
        expect(plc.hours).toBe(16);              // half of the 32-hour course: Basic toward Working
        expect(plan.items[2]).toMatchObject({ careerArea: "Maintenance & Facilities", weeks: 52, hours: null });
    });

    it("lets only the owner change, finish or delete a plan, and adds finished steps to the profile", async () => {
        const job = await makeJob();
        const me = await makeAlumni(), other = await makeAlumni();
        await setUserSkill(me, await skill("Teamwork"), 2);
        await setNoneYet(me, "certifications", true);
        const planId = await createPlan(me, job, (await matchFor(me, job)).gaps, 6);
        const plan = (await getPlan(planId))!;
        const plcItem = plan.items.find((item) => item.label === "PLC programming")!;
        const credentialItem = plan.items.find((item) => item.kind === "credential")!;

        expect(await setPlanItemStatus(plcItem.id, other, "done")).toBe(false);
        expect(await setPlanWeeklyHours(plan.id, other, 10)).toBe(false);
        expect(await addPlanItemToProfile(plcItem.id, me)).toBe(false);        // not finished yet

        expect(await setPlanItemStatus(plcItem.id, me, "done")).toBe(true);
        expect(await setPlanItemStatus(credentialItem.id, me, "done")).toBe(true);
        expect(await addPlanItemToProfile(plcItem.id, other)).toBe(false);
        expect(await addPlanItemToProfile(plcItem.id, me)).toBe(true);
        expect(await addPlanItemToProfile(credentialItem.id, me)).toBe(true);

        const profile = await loadCandidate(me);
        expect(profile.skills.get(await skill("PLC programming"))).toBe(2);
        expect(profile.credentials.has(await credential("TESDA NC II, Electrical Installation and Maintenance"))).toBe(true);
        expect((await matchFor(me, job)).missingRequired).toEqual([]);

        expect((await listPlans(me)).map((p) => p.id)).toEqual([plan.id]);
        expect(await deletePlan(plan.id, other)).toBe(false);
        expect(await deletePlan(plan.id, me)).toBe(true);
        expect(await getPlan(plan.id)).toBeUndefined();
    });
});
