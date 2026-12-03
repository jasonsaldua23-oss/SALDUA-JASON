import { beforeAll, describe, expect, it } from "vitest";
import { homePathFor } from "@/lib/auth/home";
import { seedCatalogue } from "@/lib/catalogue";
import { run, scalar } from "@/lib/db";
import { buildSnapshot, matchFor, rankCandidatesFor } from "@/lib/jobs";
import {
    hiringStats, inviteToApply, isOpenToWork, listInvitedIds, listInvitesFor, pipelineCounts, recentApplicants, setOpenToWork,
} from "@/models/hiring.model";
import { createJob, findApplication, getJob, saveApplication, setApplicationStatus, setJobStatus } from "@/models/job.model";
import { setUserSkill } from "@/models/skill.model";
import { findUserById } from "@/models/user.model";
import { makeAlumni } from "./helpers";

const skill = async (name: string) => (await scalar<number>("SELECT id FROM skills WHERE name = $1", [name]))!;
beforeAll(async () => { await seedCatalogue(); });

const postJob = async () => {
    const employer = await makeAlumni({ firstName: "Employer" });
    await run("UPDATE users SET role = 'employer' WHERE id = $1", [employer]);
    const id = await createJob(employer, {
        orgName: "Acme Fabrication", title: `Welder ${Date.now()}`, description: "Weld steel frames to drawings.", careerArea: "Manufacturing & Production",
        region: "Bulacan", location: "", workMode: "onsite", jobType: "full_time", minYears: 0, salary: "", closesOn: null,
        skills: [{ skillId: await skill("Welding (SMAW)"), level: 2, essential: true }], credentials: [],
    });
    return { employer, job: (await getJob(id))! };
};

describe("where each role starts", () => {
    it("sends graduates to the feed, employers to hiring and career services to the dashboard", async () => {
        const alumnus = (await findUserById(await makeAlumni()))!;
        expect(homePathFor(alumnus)).toBe("/feed");
        expect(homePathFor({ ...alumnus, role: "employer" })).toBe("/hiring");
        expect(homePathFor({ ...alumnus, role: "admin" })).toBe("/admin");
        expect(homePathFor({ ...alumnus, status: "onboarding" })).toBe("/onboarding");
    });
});

describe("finding candidates", () => {
    it("ranks only open-to-opportunities graduates who have not applied, best match first", async () => {
        const { employer, job } = await postJob();
        const strong = await makeAlumni({ firstName: "Strong" }), weak = await makeAlumni({ firstName: "Weak" });
        const hidden = await makeAlumni({ firstName: "Hidden" }), applied = await makeAlumni({ firstName: "Applied" });
        const weld = await skill("Welding (SMAW)");
        await setUserSkill(strong, weld, 3);
        await setUserSkill(hidden, weld, 3);
        await setUserSkill(weak, weld, 1);
        for (const id of [strong, weak, applied]) await setOpenToWork(id, true);
        await saveApplication(job.id, applied, "", await buildSnapshot((await findUserById(applied))!, await matchFor(applied, job)));

        expect(await isOpenToWork(hidden)).toBe(false);
        const ids = (await rankCandidatesFor(job, 1000)).map((c) => c.person.id);
        expect(ids).not.toContain(hidden);
        expect(ids).not.toContain(applied);
        expect(ids).not.toContain(employer);
        expect(ids.indexOf(strong)).toBeLessThan(ids.indexOf(weak));
    });

    it("invites a graduate once, and lists open invitations for them", async () => {
        const { employer, job } = await postJob();
        const grad = await makeAlumni();
        expect(await inviteToApply(job.id, grad, employer)).toBe(true);
        expect(await inviteToApply(job.id, grad, employer)).toBe(false);
        expect((await listInvitedIds(job.id)).has(grad)).toBe(true);
        expect(await listInvitesFor(grad)).toMatchObject([{ jobId: job.id, applied: false }]);

        await saveApplication(job.id, grad, "", await buildSnapshot((await findUserById(grad))!, await matchFor(grad, job)));
        expect((await listInvitesFor(grad))[0].applied).toBe(true);
        await setJobStatus(job.id, employer, "closed");
        expect(await listInvitesFor(grad)).toEqual([]);
    });
});

describe("hiring dashboard", () => {
    it("counts applicants per stage and overall", async () => {
        const { employer, job } = await postJob();
        const [a, b, c] = [await makeAlumni(), await makeAlumni(), await makeAlumni()];
        for (const id of [a, b, c]) {
            await saveApplication(job.id, id, "", await buildSnapshot((await findUserById(id))!, await matchFor(id, job)));
        }
        await setApplicationStatus((await findApplication(job.id, b))!.id, "interview", "Monday");
        await setApplicationStatus((await findApplication(job.id, c))!.id, "hired", "");

        expect((await pipelineCounts([job.id])).get(job.id)).toEqual({ received: 1, shortlisted: 0, interview: 1, hired: 1, not_selected: 0 });
        expect(await hiringStats(employer)).toEqual({ openJobs: 1, applicants: 3, toReview: 1, newThisWeek: 3, interviews: 1, hired: 1 });
        expect(await recentApplicants(employer)).toHaveLength(3);
    });
});
