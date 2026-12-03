import { describe, expect, it } from "vitest";
import { canMessage } from "@/lib/messaging-rules";
import { rankMentors } from "@/lib/mentors";
import { isoToManilaInput, manilaInputToIso } from "@/lib/time";
import { sessionSchema } from "@/lib/validation/mentorship";
import { sendRequest } from "@/models/connection.model";
import { saveExperience } from "@/models/experience.model";
import {
    cancelMentorshipRequest, createMentorship, endMentorship, findOpenMentorship, getMentorship, listMentorCandidates, listSessions,
    proposeSession, respondToMentorship, saveMentorSettings,
} from "@/models/mentorship.model";
import { findUserById } from "@/models/user.model";
import { makeAlumni } from "./helpers";

const mentorSettings = (topics: string[], maxMentees = 2) => ({ accepting: true, maxMentees, availability: "Saturday mornings", about: "", topics });

describe("Philippine time", () => {
    it("reads form times as UTC+8 and writes them back the same way", () => {
        expect(manilaInputToIso("2026-11-07T09:30")).toBe("2026-11-07T01:30:00.000Z");
        expect(isoToManilaInput("2026-11-07T01:30:00.000Z")).toBe("2026-11-07T09:30");
        expect(manilaInputToIso("next Saturday")).toBeNull();
    });

    it("accepts only future sessions, with a place for in-person ones", () => {
        const future = isoToManilaInput(new Date(Date.now() + 86_400_000).toISOString());
        expect(sessionSchema.safeParse({ scheduledAt: future, durationMinutes: "60", mode: "online", location: "", agenda: "" }).success).toBe(true);
        expect(sessionSchema.safeParse({ scheduledAt: "2020-01-01T09:00", durationMinutes: "60", mode: "online" }).success).toBe(false);
        const noPlace = sessionSchema.safeParse({ scheduledAt: future, durationMinutes: "60", mode: "in_person", location: "" });
        expect(noPlace.success).toBe(false);
        expect(noPlace.error?.issues[0].path).toEqual(["location"]);
    });
});

describe("finding a mentor", () => {
    it("suggests earlier graduates with free places, best fit first, with reasons", async () => {
        const seeker = await makeAlumni({ program: "Electrical Technology", gradYear: 2024 });
        const senior = await makeAlumni({ firstName: "Senior", program: "Electrical Technology", gradYear: 2015 });
        const peer = await makeAlumni({ firstName: "Peer", program: "Computer Technology", gradYear: 2022 });
        const younger = await makeAlumni({ firstName: "Younger", gradYear: 2025 });
        const full = await makeAlumni({ firstName: "Full", gradYear: 2010 });
        await saveMentorSettings(senior, mentorSettings(["Maintenance & Facilities", "Licensure and certification"]));
        await saveMentorSettings(peer, mentorSettings(["Computing & IT"]));
        await saveMentorSettings(younger, mentorSettings(["Maintenance & Facilities"]));
        await saveMentorSettings(full, mentorSettings(["Maintenance & Facilities"], 1));
        const someone = await makeAlumni();
        await createMentorship(someone, full, "Maintenance & Facilities", "Please guide me with maintenance work.");
        await respondToMentorship((await findOpenMentorship(someone, full))!, full, true, "");
        await saveExperience(senior, { title: "Maintenance Supervisor", company: "Agro Foods", careerArea: "Maintenance & Facilities", employmentType: "Full-time",
            location: "", startMonth: "2016-01", endMonth: "2021-12", description: "" });
        await sendRequest(seeker, peer);
        await sendRequest(peer, seeker);

        const candidates = await listMentorCandidates(seeker);
        expect(candidates.map((c) => c.id)).not.toContain(full);         // no free place
        const ranked = rankMentors({ program: "Electrical Technology", gradYear: 2024, interests: ["Maintenance & Facilities"], connectionIds: new Set([peer]) },
            candidates.filter((c) => [senior, peer, younger].includes(c.id)));

        expect(ranked.map((r) => r.mentor.id)).toEqual([senior, peer]);  // the 2025 graduate is not suggested
        expect(ranked[0].reasons).toEqual(["Helps with Maintenance & Facilities", "6 years in Maintenance & Facilities", "Also Electrical Technology", "Class of 2015"]);
        expect(ranked[1].reasons).toEqual(["Class of 2022", "You are connected"]);
        expect(rankMentors({ program: null, gradYear: 2024, interests: [], connectionIds: new Set() }, candidates, "Licensure and certification")
            .map((r) => r.mentor.id)).toEqual([senior]);
    });
});

describe("mentorships", () => {
    // Regression: accepting different requests at once must share the mentor's capacity lock.
    it("does not exceed capacity when two requests are accepted concurrently", async () => {
        const mentor = await makeAlumni(), a = await makeAlumni(), b = await makeAlumni();
        await saveMentorSettings(mentor, mentorSettings(["Job hunting and interviews"], 1));
        const first = await createMentorship(a, mentor, "Job hunting and interviews", "Please help me.");
        const second = await createMentorship(b, mentor, "Job hunting and interviews", "Please help me too.");
        const results = await Promise.all([
            respondToMentorship(first, mentor, true, ""), respondToMentorship(second, mentor, true, ""),
        ]);
        expect(results.sort()).toEqual(["accepted", "full"]);
    });
    it("lets the mentor accept within their limit, and opens messaging between the two", async () => {
        const mentor = await makeAlumni({ gradYear: 2015 }), a = await makeAlumni(), b = await makeAlumni();
        await saveMentorSettings(mentor, mentorSettings(["Job hunting and interviews"], 1));
        const first = await createMentorship(a, mentor, "Job hunting and interviews", "I would like help preparing for interviews.");
        const second = await createMentorship(b, mentor, "Job hunting and interviews", "Could you review my résumé please?");
        await expect(createMentorship(a, mentor, "Job hunting and interviews", "Again")).rejects.toThrow();   // one open request per pair

        const userA = (await findUserById(a))!, userB = (await findUserById(b))!, userMentor = (await findUserById(mentor))!;
        expect(await canMessage(userA, userMentor)).toBe(false);
        expect(await respondToMentorship(first, a, true, "")).toBe("not_found");                // only the mentor answers
        expect(await respondToMentorship(first, mentor, true, "Happy to help!")).toBe("accepted");
        expect(await respondToMentorship(second, mentor, true, "")).toBe("full");
        expect(await respondToMentorship(second, mentor, false, "My places are full.")).toBe("declined");
        expect(await getMentorship(second)).toMatchObject({ status: "declined", responseMessage: "My places are full." });
        expect(await canMessage(userA, userMentor)).toBe(true);
        expect(await canMessage(userB, userMentor)).toBe(false);
    });

    it("lets the mentee cancel a waiting request, and either side end a mentorship, cancelling planned sessions", async () => {
        const mentor = await makeAlumni(), mentee = await makeAlumni(), other = await makeAlumni();
        await saveMentorSettings(mentor, mentorSettings(["Further studies"]));
        const waiting = await createMentorship(other, mentor, "Further studies", "Thinking about a master's degree.");
        expect(await cancelMentorshipRequest(waiting, mentor)).toBe(false);
        expect(await cancelMentorshipRequest(waiting, other)).toBe(true);

        const id = await createMentorship(mentee, mentor, "Further studies", "Which graduate programmes fit a BIT degree?");
        await respondToMentorship(id, mentor, true, "");
        await proposeSession(id, mentee, { scheduledAt: new Date(Date.now() + 86_400_000).toISOString(), durationMinutes: 60, mode: "online", location: "", agenda: "" });
        expect(await endMentorship(id, other)).toBe(false);
        expect(await endMentorship(id, mentee)).toBe(true);
        expect((await getMentorship(id))!.status).toBe("ended");
        expect((await listSessions(id)).map((s) => s.status)).toEqual(["cancelled"]);
        expect(await canMessage((await findUserById(mentee))!, (await findUserById(mentor))!)).toBe(true);    // ended mentorships can still talk
    });
});
