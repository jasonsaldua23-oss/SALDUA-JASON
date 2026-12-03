import { beforeAll, describe, expect, it } from "vitest";
import { seedCatalogue } from "@/lib/catalogue";
import { one, scalar } from "@/lib/db";
import {
    adminStats, closeReports, listReportGroups, reviewCredential, rolesAvailableTo, saveMatchWeights, searchUsers, setJobHidden, setPostHidden, setSuspended,
} from "@/models/admin.model";
import { credentialIdFor } from "@/models/certification.model";
import { createJob, listOpenJobs, loadMatchWeights } from "@/models/job.model";
import { createPost, getPosts, saveReport } from "@/models/post.model";
import { saveEmployerDetails } from "@/models/profile.model";
import { insertSession } from "@/models/session.model";
import { makeAlumni } from "./helpers";

beforeAll(async () => { await seedCatalogue(); });
const sessions = async (userId: number) => (await scalar<number>("SELECT COUNT(*) FROM sessions WHERE user_id = $1", [userId])) ?? 0;

describe("managing people", () => {
    it("suspends only verified accounts, signs them out and hides their posts; reinstating undoes it", async () => {
        const member = await makeAlumni({ firstName: "Suspendable" }), viewer = await makeAlumni();
        await insertSession(`hash-${member}`, member, new Date(Date.now() + 86_400_000).toISOString());
        const post = await createPost(member, { body: "Hello", imageFileId: null, linkUrl: "", repostOf: null });

        expect(await setSuspended(member, true)).toBe(true);
        expect(await setSuspended(member, true)).toBe(false);
        expect(await sessions(member)).toBe(0);
        expect(await getPosts([post], viewer)).toEqual([]);
        expect(await setSuspended(member, false)).toBe(true);
        expect(await getPosts([post], viewer)).toHaveLength(1);

        const pending = await makeAlumni({ status: "pending" });
        expect(await setSuspended(pending, true)).toBe(false);
    });

    it("offers only the roles a person's details support", async () => {
        const alumnus = await makeAlumni();
        expect(await rolesAvailableTo(alumnus)).toEqual(["alumni", "admin"]);
        await saveEmployerDetails(alumnus, { orgName: "Acme", industry: "IT", website: "", region: "Bulacan", about: "", contactTitle: "Owner" });
        expect(await rolesAvailableTo(alumnus)).toEqual(["alumni", "employer", "admin"]);
    });

    it("finds people by name or email with filters", async () => {
        const id = await makeAlumni({ firstName: "Zebedee", lastName: "Quill" });
        expect((await searchUsers({ q: "zebedee quill" })).users.map((u) => u.id)).toEqual([id]);
        expect((await searchUsers({ q: "zebedee", role: "employer" })).users).toEqual([]);
    });
});

describe("moderation and reports", () => {
    it("groups reports by what was reported and closes them together", async () => {
        const author = await makeAlumni({ firstName: "Reported" }), a = await makeAlumni(), b = await makeAlumni(), admin = await makeAlumni();
        const post = await createPost(author, { body: "Buy cheap followers here!", imageFileId: null, linkUrl: "", repostOf: null });
        await saveReport(a, "post", post, "Spam or scam", "");
        await saveReport(b, "post", post, "Spam or scam", "Same link everywhere");

        const group = (await listReportGroups("open")).find((g) => g.targetType === "post" && g.targetId === post)!;
        expect(group.reports).toHaveLength(2);
        expect(group.preview).toMatchObject({ text: "Buy cheap followers here!", href: `/posts/${post}`, ownerId: author, gone: false });

        await setPostHidden(post, admin, true);
        expect(await closeReports("post", post, admin, "removed")).toBe(2);
        expect(await closeReports("post", post, admin, "removed")).toBe(0);
        expect((await listReportGroups("handled")).find((g) => g.targetId === post && g.targetType === "post")?.status).toBe("removed");
    });

    it("keeps hidden jobs out of job lists", async () => {
        const poster = await makeAlumni(), admin = await makeAlumni();
        const skill = (await scalar<number>("SELECT id FROM skills LIMIT 1"))!;
        const title = `Hideable ${Date.now()}`;
        const job = await createJob(poster, {
            orgName: "Acme", title, description: "A job that will be hidden.", careerArea: "Computing & IT", region: "Bulacan", location: "",
            workMode: "onsite", jobType: "full_time", minYears: 0, salary: "", closesOn: null, skills: [{ skillId: skill, level: 1, essential: true }], credentials: [],
        });
        expect(await listOpenJobs({ q: title })).toHaveLength(1);
        await setJobHidden(job, admin, true);
        expect(await listOpenJobs({ q: title })).toHaveLength(0);
    });
});

describe("catalogue and settings", () => {
    it("approves a typed credential under a clean name, unless that name is taken", async () => {
        const member = await makeAlumni();
        const typed = await credentialIdFor("forklift  operator permit", member);
        expect(await reviewCredential(typed, "Forklift Operator Permit")).toBe(true);
        expect(await one("SELECT name, created_by FROM credentials WHERE id = $1", [typed])).toEqual({ name: "Forklift Operator Permit", created_by: null });
        const other = await credentialIdFor("Crane rigging certificate", member);
        expect(await reviewCredential(other, "forklift operator permit")).toBe(false);
    });

    it("saves the match weights every score uses", async () => {
        await saveMatchWeights({ skills: 60, cred: 20, exp: 10, pref: 10 });
        expect(await loadMatchWeights()).toEqual({ skills: 60, cred: 20, exp: 10, pref: 10 });
        await saveMatchWeights({ skills: 50, cred: 20, exp: 20, pref: 10 });
    });

    it("counts what the overview shows", async () => {
        const stats = await adminStats();
        expect(stats.alumni).toBeGreaterThan(0);
        expect(Object.values(stats).every((value) => Number.isInteger(value))).toBe(true);
    });
});
