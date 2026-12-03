// Demo mentors, mentorships and sessions (phase 8). Runs only while nobody has mentor settings yet.
import { scalar } from "@/lib/db";
import { notifyUser } from "@/lib/notify";
import { createMentorship, proposeSession, respondToMentorship, saveMentorSettings, setSessionStatus } from "@/models/mentorship.model";
import { findUserRowByEmail } from "@/models/user.model";

const id = async (name: string) => {
    const row = await findUserRowByEmail(`${name}@demo.skillbridge.test`);
    if (!row) throw new Error(`Demo account ${name} is missing; run the account seed first.`);
    return row.id;
}

const daysFromNow = (days: number, hourManila: number) => {
    const date = new Date(Date.now() + days * 86_400_000);
    date.setUTCHours(hourManila - 8, 0, 0, 0);
    return date.toISOString();
}

const MENTORS = [
    { name: "nestor.pascual", maxMentees: 3, availability: "Saturday mornings, online or in Meycauayan",
        about: "Maintenance supervisor at a food plant since 2018. I can help with preventive maintenance, PLCs, the EIM NC II and your first supervisor role.",
        topics: ["Maintenance & Facilities", "Electrical & Electronics", "Licensure and certification", "First job and workplace skills"] },
    { name: "grace.villareal", maxMentees: 2, availability: "Weekday evenings, online",
        about: "IT manager in logistics. Happy to talk about networking careers, certifications and interviews.",
        topics: ["Computing & IT", "Job hunting and interviews", "Licensure and certification"] },
    { name: "paul.navarro", maxMentees: 2, availability: "Sunday afternoons, online",
        about: "Senior CAD drafter. I review portfolios and help new drafters with AutoCAD standards.",
        topics: ["Drafting & Design", "Job hunting and interviews", "Starting a business"] },
    { name: "rico.garcia", maxMentees: 1, availability: "Weekends", about: "", topics: ["Electrical & Electronics", "Maintenance & Facilities"] },
];

export const seedMentorship = async () => {
    if (((await scalar<number>("SELECT COUNT(*) FROM mentor_settings")) ?? 0) > 0) return 0;
    for (const mentor of MENTORS) {
        await saveMentorSettings(await id(mentor.name), { accepting: true, maxMentees: mentor.maxMentees, availability: mentor.availability, about: mentor.about, topics: mentor.topics });
    }

    // Pia and Nestor: an active mentorship with a session done and the next one confirmed
    const pia = await id("pia.aquino"), nestor = await id("nestor.pascual");
    const active = await createMentorship(pia, nestor, "Maintenance & Facilities",
        "Good day, Sir Nestor! I'm a Machine Technology graduate working as a production technician. I want to move into maintenance and would value your advice on PLCs and the EIM NC II.");
    await respondToMentorship(active, nestor, true, "Happy to help, Pia. Let's start with a short call this Saturday.");
    const past = await proposeSession(active, nestor, { scheduledAt: daysFromNow(-6, 9), durationMinutes: 60, mode: "online", location: "https://meet.example.org/pia-nestor", agenda: "Your goals, and a plan for the EIM NC II." });
    await setSessionStatus(past, "done");
    const next = await proposeSession(active, pia, { scheduledAt: daysFromNow(8, 9), durationMinutes: 90, mode: "in_person", location: "Bulacan Agro Foods, Meycauayan (maintenance office)", agenda: "Hands-on practice with the PLC trainer kit." });
    await setSessionStatus(next, "confirmed");

    // Juan has asked Grace; she has not answered yet
    const juan = await id("juan.delacruz"), grace = await id("grace.villareal");
    const waiting = await createMentorship(juan, grace, "Computing & IT",
        "Hello Ma'am Grace! I'm in IT support and want to become a network administrator. Could you guide me on the CCNA and which skills to build first?");
    await notifyUser(grace, { type: "mentorship_request", actorId: juan, entityType: "mentorship", entityId: waiting });
    return 2;
}
