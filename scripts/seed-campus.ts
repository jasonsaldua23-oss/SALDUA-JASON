// Demo announcements, events and tracer survey answers (phase 9). Each part runs only while its table is empty.
import { scalar } from "@/lib/db";
import { saveAnnouncement, saveEvent, saveTracerResponse } from "@/models/campus.model";
import type { TracerAnswers } from "@/lib/tracer";
import { findUserRowByEmail } from "@/models/user.model";

const id = async (name: string) => (await findUserRowByEmail(`${name}@demo.skillbridge.test`))?.id;

// Philippine time, `days` from today at `hour`
const at = (days: number, hour: number, minute = 0) => {
    const date = new Date(Date.now() + days * 86_400_000);
    date.setUTCHours(hour - 8, minute, 0, 0);
    return date.toISOString();
}
const dateIn = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

const base = (overrides: TracerAnswers): TracerAnswers => ({
    civil_status: "Single", further_study: "No", employed: "Yes", employment_type: "Regular or permanent", job_level: "Professional, technical or supervisory",
    work_place: "Local", related: "Yes", income: "₱20,000 to ₱24,999", first_job_time: "1 to 6 months", found_by: "Recommended by someone",
    competencies: ["Technical skills of my major", "Problem solving"], ...overrides,
});

// [demo account, answers]
const TRACER: [string, TracerAnswers][] = [
    ["pia.aquino", base({ sex: "Female", address: "Malolos, Bulacan", job_level: "Rank and file or clerical", income: "₱15,000 to ₱19,999", found_by: "Arranged by the school's job placement office", suggestions: "More hours on CNC programming and PLC basics." })],
    ["juan.delacruz", base({ sex: "Male", address: "Meycauayan, Bulacan", employment_type: "Contractual", income: "₱15,000 to ₱19,999", found_by: "Online job site or social media", competencies: ["Information technology", "Communication"] })],
    ["mark.santos", base({ sex: "Male", address: "Malolos, Bulacan", found_by: "Through Skillbridge" })],
    ["joy.ramos", base({ sex: "Female", address: "Baliwag, Bulacan", income: "₱25,000 to ₱29,999", found_by: "Online job site or social media", competencies: ["Information technology", "Critical thinking"], suggestions: "Teach a modern web framework in the Computer Technology major." })],
    ["rico.garcia", base({ sex: "Male", address: "Plaridel, Bulacan", found_by: "Walk-in application", further_study: "Yes, a TESDA or short course" })],
    ["liezel.flores", base({ sex: "Female", address: "Malolos, Bulacan", employed: "No", unemployed_reason: "Lack of work experience", competencies: ["Communication"] })],
    ["kevin.bautista", base({ sex: "Male", address: "Angeles, Pampanga", found_by: "Job fair or PESO" })],
    ["andrea.lim", base({ sex: "Female", address: "Guiguinto, Bulacan", employed: "Never been employed", unemployed_reason: "Further study", further_study: "Yes, a degree or graduate study" })],
    ["paul.navarro", base({ sex: "Male", address: "Quezon City", job_level: "Managerial or executive", income: "₱30,000 and above", first_job_time: "Less than 1 month" })],
    ["bea.torres", base({ sex: "Female", address: "Malolos, Bulacan", employment_type: "Temporary", income: "₱10,000 to ₱14,999", first_job_time: "7 to 11 months" })],
    ["jerome.castillo", base({ sex: "Male", address: "Calumpit, Bulacan", found_by: "Information from friends" })],
    ["nestor.pascual", base({ sex: "Male", civil_status: "Married", address: "Meycauayan, Bulacan", job_level: "Managerial or executive", income: "₱30,000 and above", first_job_time: "Less than 1 month", suggestions: "Invite alumni to give industry talks every semester." })],
    ["grace.villareal", base({ sex: "Female", civil_status: "Married", address: "Makati City", job_level: "Managerial or executive", income: "₱30,000 and above", work_place: "Local", competencies: ["Information technology", "Human relations", "Critical thinking"] })],
];

export const seedCampus = async () => {
    const careers = (await findUserRowByEmail("careers@demo.skillbridge.test"))!.id;
    let added = 0;

    if (((await scalar<number>("SELECT COUNT(*) FROM announcements")) ?? 0) === 0) {
        await saveAnnouncement(careers, { title: "Graduate tracer survey is open", audience: "alumni", linkUrl: "", showUntil: dateIn(60),
            body: "Help us see where graduates of every program go after college. The survey takes about 5 minutes: open Tracer survey in the menu. Thank you!" });
        await saveAnnouncement(careers, { title: "Post your OJT and job openings", audience: "employer", linkUrl: "", showUntil: null,
            body: "Verified employers can post jobs and internships for free. Alumni who match well are told about them right away." });
        await saveAnnouncement(careers, { title: "Career services office hours", audience: "all", linkUrl: "", showUntil: null,
            body: "Mondays to Fridays, 8 AM to 5 PM, at the Student Services building, 2nd floor. Message us on Skillbridge any time." });
        added += 3;
    }

    if (((await scalar<number>("SELECT COUNT(*) FROM events")) ?? 0) === 0) {
        await saveEvent(careers, { title: "Graduate Job Fair 2026", audience: "all", startsAt: at(12, 8), endsAt: at(12, 16), location: "BulSU Meneses Campus gymnasium", linkUrl: "",
            description: "Meet 30+ employers from hospitals, schools, hotels, BPOs, firms and factories in Bulacan, Pampanga and Metro Manila. Bring printed copies of your résumé and your TOR." });
        await saveEvent(careers, { title: "Alumni talk: from OJT to maintenance supervisor", audience: "alumni", startsAt: at(5, 14), endsAt: at(5, 16), location: "Online", linkUrl: "https://meet.example.org/alumni-talk",
            description: "Nestor Pascual (Electrical Technology 2015) shares how he grew from OJT trainee to maintenance supervisor, and answers your questions." });
        await saveEvent(careers, { title: "Résumé and interview clinic", audience: "alumni", startsAt: at(-9, 9), endsAt: at(-9, 12), location: "Student Services building, room 204", linkUrl: "",
            description: "Career services reviewed résumés one on one and ran practice interviews." });
        added += 3;
    }

    if (((await scalar<number>("SELECT COUNT(*) FROM tracer_responses")) ?? 0) === 0) {
        for (const [name, answers] of TRACER) {
            const userId = await id(name);
            if (userId) { await saveTracerResponse(userId, answers); added++; }
        }
    }
    return added;
}
