import { describe, expect, it } from "vitest";
import { scalar } from "@/lib/db";
import { MIN_GROUP, employmentStatusOf, readAnswers, summarize, summaryCsv, type TracerAnswers } from "@/lib/tracer";
import { announcementSchema, eventSchema } from "@/lib/validation/campus";
import {
    getTracerResponse, listCurrentAnnouncements, listPastEvents, listTracerResponses, listUpcomingEvents, saveAnnouncement, saveEvent, saveTracerResponse,
    tracerCoverage,
} from "@/models/campus.model";
import { makeAlumni } from "./helpers";

const form = (fields: Record<string, string | string[]>) => {
    const data = new FormData();
    for (const [key, value] of Object.entries(fields)) for (const v of [value].flat()) data.append(key, v);
    return data;
};

const EMPLOYED = {
    sex: "Female", civil_status: "Single", address: "Malolos, Bulacan", further_study: "No", employed: "Yes",
    employment_type: "Regular or permanent", job_level: "Professional, technical or supervisory", work_place: "Local", related: "Yes",
    income: "₱20,000 to ₱24,999", first_job_time: "1 to 6 months", found_by: "Through Skillbridge", competencies: ["Problem solving", "Technical skills of my major"],
};

describe("tracer survey", () => {
    it("keeps only the questions that apply, and asks for every required one", () => {
        const { answers, errors } = readAnswers(form({ ...EMPLOYED, unemployed_reason: "Family concern", suggestions: "More PLC lab hours." }));
        expect(errors).toEqual({});
        expect(answers.unemployed_reason).toBeUndefined();                // only asked of people without work
        expect(answers.competencies).toEqual(["Problem solving", "Technical skills of my major"]);
        expect(employmentStatusOf(answers)).toBe("Employed, relevant field");

        const missing = readAnswers(form({ sex: "Female", employed: "No" }));
        expect(Object.keys(missing.errors)).toEqual(expect.arrayContaining(["civil_status", "address", "further_study", "unemployed_reason", "competencies"]));
        expect(missing.errors.income).toBeUndefined();
        expect(readAnswers(form({ ...EMPLOYED, facebook: "https://example.com/me" })).errors.facebook).toBeDefined();
        expect(readAnswers(form({ ...EMPLOYED, employed: "Maybe" })).errors.employed).toEqual(["Choose an answer."]);
    });

    it("maps answers to the employment status used across Skillbridge", () => {
        expect(employmentStatusOf({ employed: "Never been employed" })).toBe("Seeking employment");
        expect(employmentStatusOf({ employed: "Yes", employment_type: "Self-employed" })).toBe("Self-employed");
        expect(employmentStatusOf({ employed: "Yes", employment_type: "Contractual", related: "No" })).toBe("Employed, other field");
    });

    it("saves one response per graduate and sets their profile's employment status", async () => {
        const me = await makeAlumni({ gradYear: 2019, program: "Drafting Technology" });
        const { answers } = readAnswers(form(EMPLOYED));
        await saveTracerResponse(me, answers);
        await saveTracerResponse(me, { ...answers, related: "No" });
        expect(await getTracerResponse(me)).toMatchObject({ employmentStatus: "Employed, other field" });
        expect(await scalar<string>("SELECT employment_status FROM profiles WHERE user_id = $1", [me])).toBe("Employed, other field");
        expect(await listTracerResponses({ gradYear: 2019, program: "Drafting Technology" })).toHaveLength(1);
        expect(await tracerCoverage({ gradYear: 2019, program: "Drafting Technology" })).toMatchObject({ responded: 1 });
    });

    it("summarizes among those asked, and leaves small groups and small conditional questions out of the CSV", () => {
        const employed = readAnswers(form(EMPLOYED)).answers;
        const looking = readAnswers(form({ ...EMPLOYED, employed: "No", unemployed_reason: "No job opportunity" })).answers;
        const responses: TracerAnswers[] = [employed, employed, employed, looking, looking];
        const income = summarize(responses).questions.find((q) => q.key === "income")!;
        expect(income.asked).toBe(3);
        expect(income.counts.find((c) => c.option === "₱20,000 to ₱24,999")!.count).toBe(3);

        const csvResponses: TracerAnswers[] = [employed, employed, employed, employed, employed, looking, looking];
        const csv = summaryCsv([
            { gradYear: 2023, program: "Machine Technology", responses: csvResponses },
            { gradYear: 2024, program: "Computer Technology", responses: responses.slice(0, MIN_GROUP - 1) },
        ]);
        expect(csv).toContain('2023,Machine Technology,7,Present gross monthly income,"₱20,000 to ₱24,999",5,100');
        expect(csv).not.toContain("Main reason you are not employed");
        expect(csv).not.toContain("2024");
    });
});

describe("announcements and events", () => {
    it("shows each audience its own and everyone's, until the end date", async () => {
        const admin = await makeAlumni();
        const tag = `T${Date.now()}`;
        await saveAnnouncement(admin, { title: `${tag} for all`, body: "Hello everyone", audience: "all", linkUrl: "", showUntil: null });
        await saveAnnouncement(admin, { title: `${tag} alumni`, body: "Hello graduates", audience: "alumni", linkUrl: "", showUntil: null });
        await saveAnnouncement(admin, { title: `${tag} expired`, body: "Old news", audience: "all", linkUrl: "", showUntil: "2020-01-01" });
        const titles = async (role: "alumni" | "employer" | "admin") => (await listCurrentAnnouncements(role, 100)).map((a) => a.title).filter((t) => t.startsWith(tag));
        expect((await titles("alumni")).sort()).toEqual([`${tag} alumni`, `${tag} for all`]);
        expect(await titles("employer")).toEqual([`${tag} for all`]);
        expect(await titles("admin")).toHaveLength(2);
    });

    it("lists upcoming and past events separately", async () => {
        const admin = await makeAlumni();
        const at = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
        const fair = await saveEvent(admin, { title: "Job fair", description: "Meet employers", startsAt: at(3), endsAt: at(3.2), location: "Gym", linkUrl: "", audience: "all" });
        const talk = await saveEvent(admin, { title: "Alumni talk", description: "Careers in IT", startsAt: at(-3), endsAt: null, location: "Online", linkUrl: "", audience: "employer" });
        expect((await listUpcomingEvents("alumni")).map((e) => e.id)).toContain(fair);
        expect((await listPastEvents("alumni")).map((e) => e.id)).not.toContain(talk);   // employers only
        expect((await listPastEvents("employer")).map((e) => e.id)).toContain(talk);
    });

    it("validates the forms", () => {
        expect(announcementSchema.safeParse({ title: "Hi", body: "Too short", audience: "everyone" }).success).toBe(false);
        expect(announcementSchema.safeParse({ title: "Job fair", body: "Bring your résumé.", audience: "all", showUntil: "2020-01-01" }).success).toBe(false);
        const ends = eventSchema.safeParse({ title: "Job fair", description: "Meet 20 employers.", startsAt: "2030-03-02T09:00", endsAt: "2030-03-02T08:00", location: "Gym", audience: "all" });
        expect(ends.error?.issues[0]).toMatchObject({ path: ["endsAt"], message: "It cannot end before it starts." });
        const ok = eventSchema.parse({ title: "Job fair", description: "Meet 20 employers.", startsAt: "2030-03-02T09:00", endsAt: "", location: "Gym", audience: "all" });
        expect(ok).toMatchObject({ startsAt: "2030-03-02T01:00:00.000Z", endsAt: null, linkUrl: "" });
    });
});
