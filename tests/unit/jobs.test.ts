import { beforeAll, describe, expect, it } from "vitest";
import { seedCatalogue } from "@/lib/catalogue";
import { scalar } from "@/lib/db";
import { buildSnapshot, matchFor, notifyStrongMatches, rankedJobsFor } from "@/lib/jobs";
import { canMessage } from "@/lib/messaging-rules";
import { manilaToday } from "@/lib/personal";
import { jobInputFromForm, jobSchema } from "@/lib/validation/jobs";
import {
    createJob, findApplication, getJob, isJobOpen, listApplicationsByApplicant, listApplicationsForJob, listOpenJobs, listSavedJobIds, saveApplication,
    setApplicationStatus, setJobStatus, toggleSavedJob, updateJob, withdrawApplication, type JobInput,
} from "@/models/job.model";
import { listNotifications } from "@/models/notification.model";
import { saveCareerPreferences } from "@/models/profile.model";
import { setUserSkill } from "@/models/skill.model";
import { findUserById } from "@/models/user.model";
import { makeAlumni } from "./helpers";

const skill = async (name: string) => (await scalar<number>("SELECT id FROM skills WHERE name = $1", [name]))!;
const inDays = (days: number) => manilaToday(new Date(Date.now() + days * 86_400_000));

const job = async (overrides: Partial<JobInput> = {}): Promise<JobInput> => ({
    orgName: "Bulacan Precision Works", title: "CNC Machine Operator", description: "Run CNC lathes and milling machines on the day shift.",
    careerArea: "Manufacturing & Production", region: "Bulacan", location: "Malolos, Bulacan", workMode: "onsite", jobType: "full_time",
    minYears: 0, salary: "", closesOn: null,
    skills: [{ skillId: await skill("Machine operation"), level: 2, essential: true }],
    credentials: [],
    ...overrides,
});

beforeAll(async () => { await seedCatalogue(); });

describe("posting jobs", () => {
    it("stores the requirements, matching a typed credential to the catalogue", async () => {
        const poster = await makeAlumni();
        const id = await createJob(poster, await job({
            skills: [{ skillId: await skill("Machine operation"), level: 2, essential: true }, { skillId: await skill("5S and lean practices"), level: 1, essential: false }],
            credentials: [{ name: "dole 40 hour basic osh training", mandatory: true }, { name: "Forklift operator permit", mandatory: false }],
        }));
        const saved = (await getJob(id))!;
        expect(saved.skills.map((s) => [s.name, s.level, s.essential])).toEqual([["Machine operation", 2, true], ["5S and lean practices", 1, false]]);
        // "dole 40 hour basic osh training" is the catalogue's "DOLE 40-hour Basic OSH Training"; the permit is new
        expect(saved.credentials.map((c) => [c.name, c.mandatory])).toEqual([["DOLE 40-hour Basic OSH Training", true], ["Forklift operator permit", false]]);
    });

    it("lets only the poster edit or close a job", async () => {
        const poster = await makeAlumni(), other = await makeAlumni();
        const id = await createJob(poster, await job());
        expect(await updateJob(id, other, await job({ title: "Changed" }))).toBe(false);
        expect(await setJobStatus(id, other, "closed")).toBe(false);
        expect(await updateJob(id, poster, await job({ title: "Senior CNC Operator" }))).toBe(true);
        expect((await getJob(id))!.title).toBe("Senior CNC Operator");
    });

    it("lists only open jobs that match every filter", async () => {
        const poster = await makeAlumni();
        const tag = `Probe${Date.now()}`;
        const open = await createJob(poster, await job({ title: `${tag} welder`, careerArea: "Manufacturing & Production" }));
        const otherArea = await createJob(poster, await job({ title: `${tag} drafter`, careerArea: "Drafting & Design" }));
        const closed = await createJob(poster, await job({ title: `${tag} closed` }));
        await setJobStatus(closed, poster, "closed");
        const expired = await createJob(poster, await job({ title: `${tag} expired`, closesOn: inDays(-1) }));

        expect((await listOpenJobs({ q: tag })).map((j) => j.id).sort()).toEqual([open, otherArea].sort());
        expect((await listOpenJobs({ q: tag, area: "Drafting & Design" })).map((j) => j.id)).toEqual([otherArea]);
        expect(isJobOpen((await getJob(expired))!)).toBe(false);
        expect(isJobOpen({ status: "open", hiddenAt: null, closesOn: inDays(0) })).toBe(true);   // open through its closing day
    });

    it("saves and unsaves a job", async () => {
        const poster = await makeAlumni(), reader = await makeAlumni();
        const id = await createJob(poster, await job());
        expect(await toggleSavedJob(reader, id)).toBe(true);
        expect(await listSavedJobIds(reader)).toEqual([id]);
        expect(await toggleSavedJob(reader, id)).toBe(false);
        expect(await listSavedJobIds(reader)).toEqual([]);
    });
});

describe("job form", () => {
    const form = (rows: Record<string, string | string[]>) => {
        const data = new FormData();
        for (const [key, value] of Object.entries(rows)) for (const v of [value].flat()) data.append(key, v);
        return data;
    };
    const base = {
        title: "Electronics Technician", orgName: "Northlink", description: "Repair printed circuit assemblies that fail testing on the line.",
        careerArea: "Electrical & Electronics", region: "Pampanga", workMode: "onsite", jobType: "full_time", minYears: "0",
    };

    it("reads the repeated skill and credential rows, skipping blank ones", async () => {
        const circuit = await skill("Circuit troubleshooting");
        const teamwork = await skill("Teamwork");
        const parsed = jobSchema.safeParse(jobInputFromForm(form({
            ...base,
            skillId: [String(circuit), "", String(teamwork)], skillLevel: ["2", "1", "1"], skillImportance: ["essential", "essential", "preferred"],
            credentialName: ["", "PRC ECT license"], credentialImportance: ["required", "required"],
        })));
        expect(parsed.success).toBe(true);
        expect(parsed.data!.skills).toEqual([
            { skillId: circuit, level: 2, essential: true }, { skillId: teamwork, level: 1, essential: false },
        ]);
        expect(parsed.data!.credentials).toEqual([{ name: "PRC ECT license", mandatory: true }]);
        expect(parsed.data!.closesOn).toBeNull();
    });

    it("rejects a job with no skills, a repeated skill or a past closing date", async () => {
        const errors = (rows: Record<string, string | string[]>) => {
            const result = jobSchema.safeParse(jobInputFromForm(form({ ...base, ...rows })));
            return result.success ? {} : result.error.flatten().fieldErrors;
        };
        expect(errors({}).skills).toBeDefined();
        const id = String(await skill("Teamwork"));
        expect(errors({ skillId: [id, id], skillLevel: ["1", "2"], skillImportance: ["essential", "essential"] }).skills).toEqual(["Each skill can be listed once."]);
        expect(errors({ skillId: id, skillLevel: "1", skillImportance: "essential", closesOn: inDays(-3) }).closesOn).toBeDefined();
    });
});

describe("matching a person to a job", () => {
    it("uses the person's profile, and alerts only verified alumni who match strongly", async () => {
        const poster = await makeAlumni();
        const strong = await makeAlumni(), weak = await makeAlumni(), pending = await makeAlumni({ status: "pending" });
        const plc = await skill("PLC programming");
        const pm = await skill("Preventive maintenance");
        for (const person of [strong, pending]) {
            await setUserSkill(person, plc, 3);
            await setUserSkill(person, pm, 2);
            await saveCareerPreferences(person, ["Maintenance & Facilities"], ["Bulacan"]);
        }
        await setUserSkill(weak, plc, 1);

        const id = await createJob(poster, await job({
            title: `PLC Technician ${Date.now()}`, careerArea: "Maintenance & Facilities",
            skills: [{ skillId: plc, level: 2, essential: true }, { skillId: pm, level: 2, essential: false }],
        }));
        const saved = (await getJob(id))!;
        expect((await matchFor(strong, saved)).score).toBe(100);
        expect((await matchFor(weak, saved)).score).toBeLessThan(70);
        expect((await rankedJobsFor(strong)).find((row) => row.job.id === id)?.match.score).toBe(100);

        await notifyStrongMatches(id);
        const alerted = async (userId: number) => (await listNotifications(userId)).some((n) => n.type === "job_match" && n.entityId === id);
        expect(await alerted(strong)).toBe(true);
        expect(await alerted(weak)).toBe(false);
        expect(await alerted(pending)).toBe(false);
        expect(await alerted(poster)).toBe(false);
    });
});

describe("applications", () => {
    it("keeps a snapshot, ranks applicants by match, and allows withdrawing and re-applying", async () => {
        const poster = await makeAlumni();
        const good = await makeAlumni({ firstName: "Good" }), fair = await makeAlumni({ firstName: "Fair" });
        await setUserSkill(good, await skill("Machine operation"), 3);
        const id = await createJob(poster, await job());
        const savedJob = (await getJob(id))!;
        const apply = async (userId: number) => saveApplication(id, userId, "Available immediately.", await buildSnapshot((await findUserById(userId))!, await matchFor(userId, savedJob)));
        await apply(fair);
        await apply(good);

        expect((await listApplicationsForJob(id)).map((a) => a.snapshot.name)).toEqual(["Good Alumnus", "Fair Alumnus"]);
        const application = (await findApplication(id, good))!;
        expect(application.snapshot.skills).toEqual([{ name: "Machine operation", level: 3 }]);

        // the snapshot does not change when the profile does
        await setUserSkill(good, await skill("Teamwork"), 2);
        expect((await findApplication(id, good))!.snapshot.skills).toHaveLength(1);

        await setApplicationStatus(application.id, "interview", "Monday 9 AM");
        expect(await findApplication(id, good)).toMatchObject({ status: "interview", statusMessage: "Monday 9 AM" });
        // Regression: resubmitting an active application preserves the employer's decision and original snapshot.
        expect(await apply(good)).toBe(false);
        expect(await findApplication(id, good)).toMatchObject({ status: "interview", statusMessage: "Monday 9 AM", snapshot: application.snapshot });

        expect(await withdrawApplication(application.id, fair)).toBe(false);          // someone else's application
        expect(await withdrawApplication(application.id, good)).toBe(true);
        expect((await listApplicationsForJob(id)).map((a) => a.applicantId)).toEqual([fair]);
        expect(await setApplicationStatus(application.id, "hired", "")).toBe(false);  // withdrawn: no more changes

        await apply(good);   // applying again starts over
        expect(await findApplication(id, good)).toMatchObject({ status: "received", statusMessage: "", withdrawnAt: null });
        expect(await listApplicationsByApplicant(good)).toHaveLength(1);
    });

    it("lets the poster and an active applicant message each other", async () => {
        const poster = await makeAlumni(), applicant = await makeAlumni(), stranger = await makeAlumni();
        const id = await createJob(poster, await job());
        const savedJob = (await getJob(id))!;
        await saveApplication(id, applicant, "", await buildSnapshot((await findUserById(applicant))!, await matchFor(applicant, savedJob)));

        const posterUser = (await findUserById(poster))!;
        const applicantUser = (await findUserById(applicant))!;
        const strangerUser = (await findUserById(stranger))!;
        expect(await canMessage(posterUser, applicantUser)).toBe(true);
        expect(await canMessage(applicantUser, posterUser)).toBe(true);
        expect(await canMessage(strangerUser, posterUser)).toBe(false);

        await withdrawApplication((await findApplication(id, applicant))!.id, applicant);
        expect(await canMessage(posterUser, applicantUser)).toBe(false);
    });
});
