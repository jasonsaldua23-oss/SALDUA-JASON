// Demo jobs, applications, posts, connections, mentors and tracer answers for graduates outside BIT (added when Skillbridge
// opened to every degree program). Each item is added only if it is missing, so this is safe to run on any demo database.
import { one, run, scalar } from "@/lib/db";
import type { ReactionType, SkillLevel } from "@/lib/constants";
import { buildSnapshot, matchFor, notifyStrongMatches } from "@/lib/jobs";
import { notifyUser } from "@/lib/notify";
import type { TracerAnswers } from "@/lib/tracer";
import { getTracerResponse, saveTracerResponse } from "@/models/campus.model";
import { connectionState, sendRequest } from "@/models/connection.model";
import { setOpenToWork } from "@/models/hiring.model";
import { createJob, findApplication, getJob, saveApplication, setApplicationStatus, type ApplicationStatus, type JobInput } from "@/models/job.model";
import { getMentorSettings, saveMentorSettings } from "@/models/mentorship.model";
import { addComment, createPost, setReaction } from "@/models/post.model";
import { findUserById, findUserRowByEmail } from "@/models/user.model";

const id = async (name: string) => {
    const row = await findUserRowByEmail(`${name}@demo.skillbridge.test`);
    if (!row) throw new Error(`Demo account ${name} is missing; run the account seed first.`);
    return row.id;
}

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

type DemoJob = Omit<JobInput, "skills" | "closesOn"> & {
    poster: string, days: number, closesInDays: number,
    skills: [name: string, level: SkillLevel, essential: boolean][],
};

const JOBS: DemoJob[] = [
    {
        poster: "teresa.manalo", days: 4, closesInDays: 30, orgName: "Bulacan Riverside Hospital", title: "Staff Nurse, Medical-Surgical Ward",
        description: "Give safe, kind care to adult patients on our 40-bed medical-surgical ward.\n\n• Assess patients and carry out the care plan\n• Give medicines safely and document every shift\n• Work with doctors, therapists and families\n\nRotating shifts. New nurses get a four-week preceptorship.",
        careerArea: "Healthcare & Nursing", region: "Bulacan", location: "Malolos, Bulacan", workMode: "onsite", jobType: "full_time", minYears: 0,
        salary: "₱28,000 – ₱32,000 a month",
        skills: [["Patient assessment", 2, true], ["Medication administration", 2, true], ["Infection control", 2, true], ["Basic life support", 2, false], ["Health records documentation", 1, false]],
        credentials: [{ name: "PRC Registered Nurse license", mandatory: true }, { name: "Basic Life Support (BLS) certificate", mandatory: false }],
    },
    {
        poster: "teresa.manalo", days: 8, closesInDays: 25, orgName: "Bulacan Riverside Hospital", title: "Medical Technologist",
        description: "Run hematology, clinical chemistry and urinalysis tests in our 24-hour laboratory, and keep quality control records.",
        careerArea: "Science & Laboratory", region: "Bulacan", location: "Malolos, Bulacan", workMode: "onsite", jobType: "full_time", minYears: 0,
        salary: "₱25,000 – ₱28,000 a month",
        skills: [["Laboratory testing and analysis", 2, true], ["Specimen collection and processing", 2, true], ["Laboratory safety and quality control", 1, true]],
        credentials: [{ name: "PRC Registered Medical Technologist license", mandatory: true }],
    },
    {
        poster: "victor.lim", days: 6, closesInDays: 35, orgName: "Reyes & Lim CPAs", title: "Junior Accountant",
        description: "Keep the books for a portfolio of small business clients, prepare monthly financial statements and file BIR returns on time.",
        careerArea: "Accounting & Finance", region: "Metro Manila", location: "Makati City", workMode: "hybrid", jobType: "full_time", minYears: 1,
        salary: "₱25,000 – ₱30,000 a month",
        skills: [["Bookkeeping and financial records", 2, true], ["Financial statement preparation", 2, true], ["Tax compliance (BIR forms)", 1, true], ["Spreadsheet use", 2, false]],
        credentials: [{ name: "PRC Certified Public Accountant (CPA) license", mandatory: false }],
    },
    {
        poster: "victor.lim", days: 2, closesInDays: 45, orgName: "Reyes & Lim CPAs", title: "Audit Intern",
        description: "A three-month paid internship with our audit team: vouching, bank reconciliations and working papers, with a senior beside you.",
        careerArea: "Accounting & Finance", region: "Metro Manila", location: "Makati City", workMode: "onsite", jobType: "internship", minYears: 0,
        salary: "₱600 a day allowance",
        skills: [["Bookkeeping and financial records", 1, true], ["Spreadsheet use", 1, true], ["Audit support", 1, false]],
        credentials: [],
    },
    {
        poster: "joanna.pineda", days: 3, closesInDays: 20, orgName: "BrightPath Contact Solutions", title: "Customer Support Associate (Voice)",
        description: "Help customers of a telecom client by phone: billing questions, plan changes and simple troubleshooting.\n\nFresh graduates of any program are welcome. Four weeks of paid training.",
        careerArea: "Customer Service & BPO", region: "Pampanga", location: "Clark Freeport Zone, Pampanga", workMode: "onsite", jobType: "full_time", minYears: 0,
        salary: "₱20,000 – ₱24,000 a month, plus night differential",
        skills: [["Customer service (voice)", 2, true], ["English business communication", 2, true], ["Ticketing and CRM tools", 1, false], ["Problem solving", 1, false]],
        credentials: [],
    },
    {
        poster: "joanna.pineda", days: 10, closesInDays: 20, orgName: "BrightPath Contact Solutions", title: "HR Assistant (Recruitment)",
        description: "Screen applicants, run initial interviews and assessments, and keep recruitment records for our Clark site.",
        careerArea: "Business & Management", region: "Pampanga", location: "Clark Freeport Zone, Pampanga", workMode: "onsite", jobType: "full_time", minYears: 0,
        salary: "₱18,000 – ₱21,000 a month",
        skills: [["Human resource administration", 1, true], ["English business communication", 2, true], ["Office administration", 1, true], ["Psychological testing support", 1, false]],
        credentials: [],
    },
    {
        poster: "arturo.valdez", days: 5, closesInDays: 40, orgName: "Bulacan Hills Academy", title: "Junior High School Mathematics Teacher",
        description: "Teach Grade 7 and 8 mathematics, plan lessons with the math department, and advise one homeroom class.",
        careerArea: "Education & Training", region: "Bulacan", location: "Plaridel, Bulacan", workMode: "onsite", jobType: "full_time", minYears: 0,
        salary: "₱22,000 – ₱26,000 a month",
        skills: [["Lesson planning", 2, true], ["Classroom management", 2, true], ["Learner assessment", 1, true], ["Instructional materials development", 1, false]],
        credentials: [{ name: "PRC Licensed Professional Teacher (LPT) license", mandatory: true }],
    },
    {
        poster: "elena.sy", days: 7, closesInDays: 30, orgName: "Clark Vista Hotel", title: "Front Office Associate",
        description: "Welcome guests, handle check-in and check-out, and keep reservations accurate. Shifting schedule.",
        careerArea: "Hospitality & Tourism", region: "Pampanga", location: "Clark Freeport Zone, Pampanga", workMode: "onsite", jobType: "full_time", minYears: 0,
        salary: "₱18,000 – ₱21,000 a month",
        skills: [["Front office operations", 2, true], ["English business communication", 2, true], ["Customer service (voice)", 1, false]],
        credentials: [{ name: "TESDA NC II, Food and Beverage Services", mandatory: false }],
    },
    {
        poster: "elena.sy", days: 12, closesInDays: 25, orgName: "Clark Vista Hotel", title: "Sales and Marketing Assistant",
        description: "Run the hotel's social media, write promos and help the sales team follow up corporate accounts.",
        careerArea: "Sales & Marketing", region: "Pampanga", location: "Clark Freeport Zone, Pampanga", workMode: "hybrid", jobType: "full_time", minYears: 1,
        salary: "₱20,000 – ₱24,000 a month",
        skills: [["Digital marketing", 2, true], ["Social media content creation", 2, true], ["Copywriting", 1, false], ["Sales prospecting", 1, false]],
        credentials: [],
    },
    {
        poster: "ronaldo.santos", days: 9, closesInDays: 30, orgName: "Tierra Builders Inc.", title: "Junior Site Engineer",
        description: "Supervise daily work on a 12-storey residential project: check work against plans, keep the site safe, and prepare progress reports and quantity take-offs.",
        careerArea: "Construction & Civil Works", region: "Metro Manila", location: "Quezon City", workMode: "onsite", jobType: "full_time", minYears: 1,
        salary: "₱28,000 – ₱35,000 a month",
        skills: [["Construction site supervision", 2, true], ["Structural plan reading", 2, true], ["Quantity surveying and cost estimates", 1, true], ["Construction safety", 2, false]],
        credentials: [{ name: "PRC Registered Civil Engineer license", mandatory: true }],
    },
];

// [applicant, job title, status, message from the employer, days ago]
const APPLICATIONS: [string, string, ApplicationStatus, string, number][] = [
    ["maricel.santiago", "Staff Nurse, Medical-Surgical Ward", "shortlisted", "Thank you, Maricel! Please come for an interview on Thursday, 10 AM, at the HR office.", 2],
    ["lorenzo.dizon", "Customer Support Associate (Voice)", "interview", "Final interview on Monday, 2 PM, at our Clark site. Bring one valid ID.", 2],
    ["kristine.mercado", "Front Office Associate", "received", "", 3],
    ["jasmine.cruz", "Junior Accountant", "received", "", 4],
    ["angela.reyes", "HR Assistant (Recruitment)", "received", "", 1],
];

type DemoPost = { author: string, hours: number, body: string, linkUrl?: string, reactions?: [string, ReactionType][], comments?: [string, string][] };

const POSTS: DemoPost[] = [
    {
        author: "maricel.santiago", hours: 20,
        body: "Two years as a staff nurse this month. To the new RNs from our batch: the first months on the ward are hard, but ask questions and keep learning. Proud of all of you!",
        reactions: [["sofia.medina", "congrats"], ["rafael.gonzales", "congrats"], ["angela.reyes", "inspiring"]],
        comments: [["sofia.medina", "Congrats, Maricel! See you at the hospital job fair."]],
    },
    {
        author: "rafael.gonzales", hours: 44,
        body: "Fellow teachers: I put together Grade 8 math worksheets with answer keys, free to use and adapt for your classes.",
        linkUrl: "https://example.org/grade8-math-worksheets",
        reactions: [["angela.reyes", "helpful"], ["maricel.santiago", "like"]],
    },
    {
        author: "joanna.pineda", hours: 12,
        body: "BrightPath is hiring 20 customer support associates in Clark. Graduates of any program are welcome, and we train you for four weeks with pay. The job is on Skillbridge Jobs.",
        reactions: [["lorenzo.dizon", "like"], ["kristine.mercado", "like"], ["angela.reyes", "helpful"]],
        comments: [["kristine.mercado", "Is there a day shift account?"], ["joanna.pineda", "Yes, one of our accounts is on day shift. Mention it in your application note."]],
    },
    {
        author: "miguel.soriano", hours: 60,
        body: "To everyone taking the board exam this November: review a little every day, and sleep well the night before. Message me if you want my reviewer notes.",
        reactions: [["daniel.ramirez", "support"], ["rafael.gonzales", "inspiring"], ["jasmine.cruz", "support"]],
        comments: [["daniel.ramirez", "Same advice worked for my criminology board exam. Good luck to all!"]],
    },
    {
        author: "jasmine.cruz", hours: 30,
        body: "Tip for junior accountants: keep a list of BIR deadlines on your desk. Missing one costs far more than the minute it takes to check.",
        reactions: [["patricia.lopez", "helpful"], ["miguel.soriano", "like"]],
    },
];

const CONNECTIONS = [
    ["maricel.santiago", "sofia.medina"], ["rafael.gonzales", "angela.reyes"], ["lorenzo.dizon", "kristine.mercado"], ["jasmine.cruz", "patricia.lopez"],
    ["miguel.soriano", "daniel.ramirez"], ["lorenzo.dizon", "juan.delacruz"], ["patricia.lopez", "joy.ramos"], ["maricel.santiago", "rafael.gonzales"],
];

const MENTORS = [
    { name: "jasmine.cruz", maxMentees: 2, availability: "Weekday evenings, online",
        about: "CPA in audit and in-house accounting. I can help with the CPA board exam, your first audit season and moving into industry.",
        topics: ["Accounting & Finance", "Licensure and certification", "Job hunting and interviews"] },
    { name: "rafael.gonzales", maxMentees: 2, availability: "Saturday afternoons, online or in Malolos",
        about: "High school math teacher. Happy to help with the LET, demo teaching and your first year in the classroom.",
        topics: ["Education & Training", "Licensure and certification", "Further studies"] },
    { name: "miguel.soriano", maxMentees: 3, availability: "Sunday mornings, online",
        about: "Site engineer since 2020. I share board exam notes and help new engineers with site work and estimates.",
        topics: ["Construction & Civil Works", "Engineering", "Licensure and certification"] },
    { name: "maricel.santiago", maxMentees: 2, availability: "Days off, online",
        about: "Staff nurse. I can help new RNs with their first hospital job and the NLE.",
        topics: ["Healthcare & Nursing", "Licensure and certification", "First job and workplace skills"] },
];

const base = (overrides: TracerAnswers): TracerAnswers => ({
    civil_status: "Single", further_study: "No", employed: "Yes", employment_type: "Regular or permanent", job_level: "Professional, technical or supervisory",
    work_place: "Local", related: "Yes", income: "₱20,000 to ₱24,999", first_job_time: "1 to 6 months", found_by: "Online job site or social media",
    competencies: ["Technical skills of my major", "Communication"], ...overrides,
});

const TRACER: [string, TracerAnswers][] = [
    ["maricel.santiago", base({ sex: "Female", address: "Malolos, Bulacan", income: "₱25,000 to ₱29,999", first_job_time: "7 to 11 months", competencies: ["Technical skills of my major", "Human relations", "Critical thinking"] })],
    ["jasmine.cruz", base({ sex: "Female", address: "Quezon City", income: "₱30,000 and above", first_job_time: "Less than 1 month", found_by: "Recommended by someone" })],
    ["rafael.gonzales", base({ sex: "Male", address: "Malolos, Bulacan", found_by: "Walk-in application", further_study: "Yes, a degree or graduate study" })],
    ["kristine.mercado", base({ sex: "Female", address: "Angeles, Pampanga", job_level: "Rank and file or clerical", income: "₱15,000 to ₱19,999" })],
    ["daniel.ramirez", base({ sex: "Male", address: "Malolos, Bulacan", related: "No", income: "₱15,000 to ₱19,999", first_job_time: "7 to 11 months", found_by: "Information from friends" })],
    ["patricia.lopez", base({ sex: "Female", address: "Quezon City", income: "₱25,000 to ₱29,999", competencies: ["Communication", "Entrepreneurial", "Information technology"] })],
    ["miguel.soriano", base({ sex: "Male", civil_status: "Married", address: "San Jose del Monte, Bulacan", income: "₱30,000 and above", found_by: "Job fair or PESO" })],
    ["lorenzo.dizon", base({ sex: "Male", address: "San Fernando, Pampanga", related: "No", employment_type: "Contractual", competencies: ["Communication", "Information technology"] })],
    ["sofia.medina", base({ sex: "Female", address: "Malolos, Bulacan", income: "₱20,000 to ₱24,999", found_by: "Through Skillbridge" })],
    ["angela.reyes", base({ sex: "Female", address: "Guiguinto, Bulacan", employed: "Never been employed", unemployed_reason: "Lack of work experience", competencies: ["Critical thinking"] })],
];

export const seedOtherFields = async () => {
    const skillId = async (name: string) => {
        const found = await scalar<number>("SELECT id FROM skills WHERE name = $1", [name]);
        if (!found) throw new Error(`Skill "${name}" is not in the catalogue; run the catalogue seed first.`);
        return found;
    }
    const jobId = (org: string, title: string) => scalar<number>("SELECT id FROM jobs WHERE org_name = $1 AND title = $2", [org, title]);
    const added = { jobs: 0, applications: 0, posts: 0, connections: 0, mentors: 0, tracer: 0 };

    for (const { poster, days, closesInDays, skills, ...fields } of JOBS) {
        if (await jobId(fields.orgName, fields.title)) continue;
        const mappedSkills = await Promise.all(skills.map(async ([name, level, essential]) => ({ skillId: await skillId(name), level, essential })));
        const newId = await createJob(await id(poster), {
            ...fields, closesOn: inDays(closesInDays),
            skills: mappedSkills,
        });
        await run("UPDATE jobs SET created_at = $1, updated_at = $2 WHERE id = $3", [daysAgo(days), daysAgo(days), newId]);
        await notifyStrongMatches(newId);
        added.jobs++;
    }

    for (const [applicant, title, status, message, days] of APPLICATIONS) {
        const jid = await scalar<number>("SELECT id FROM jobs WHERE title = $1", [title]);
        const job = jid ? await getJob(jid) : undefined;
        const user = (await findUserById(await id(applicant)))!;
        if (!job || await findApplication(job.id, user.id)) continue;
        await saveApplication(job.id, user.id, "", await buildSnapshot(user, await matchFor(user.id, job)));
        const application = (await findApplication(job.id, user.id))!;
        await run("UPDATE applications SET created_at = $1, updated_at = $2 WHERE id = $3", [daysAgo(days), daysAgo(days), application.id]);
        await notifyUser(job.posterId, { type: "application_received", actorId: user.id, entityType: "job", entityId: job.id, data: { title: job.title } });
        if (status !== "received") {
            await setApplicationStatus(application.id, status, message);
            await notifyUser(user.id, { type: "application_status", actorId: job.posterId, entityType: "job", entityId: job.id, data: { title: job.title, status } });
        }
        added.applications++;
    }

    for (const [a, b] of CONNECTIONS) {
        const aId = await id(a), bId = await id(b);
        if ((await connectionState(aId, bId)).state !== "none") continue;
        await sendRequest(aId, bId);
        await sendRequest(bId, aId);   // the reverse request accepts it
        added.connections++;
    }

    const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
    for (const post of POSTS) {
        const author = await id(post.author);
        if (await one("SELECT 1 FROM posts WHERE author_id = $1 AND body = $2", [author, post.body])) continue;
        const postId = await createPost(author, { body: post.body, imageFileId: null, linkUrl: post.linkUrl ?? "", repostOf: null });
        await run("UPDATE posts SET created_at = $1, updated_at = $2 WHERE id = $3", [hoursAgo(post.hours), hoursAgo(post.hours), postId]);
        for (const [who, type] of post.reactions ?? []) await setReaction(postId, await id(who), type);
        for (const [i, [who, body]] of Array.from((post.comments ?? []).entries())) {
            const commentId = await addComment(postId, await id(who), body);
            await run("UPDATE comments SET created_at = $1 WHERE id = $2", [hoursAgo(post.hours - 1 - i), commentId]);
        }
        added.posts++;
    }

    for (const mentor of MENTORS) {
        const mentorId = await id(mentor.name);
        if (await getMentorSettings(mentorId)) continue;
        await saveMentorSettings(mentorId, { accepting: true, maxMentees: mentor.maxMentees, availability: mentor.availability, about: mentor.about, topics: mentor.topics });
        added.mentors++;
    }

    for (const [name, answers] of TRACER) {
        const userId = await id(name);
        if (await getTracerResponse(userId)) continue;
        await saveTracerResponse(userId, answers);
        added.tracer++;
    }

    // graduates who let employers find them
    for (const name of ["kristine.mercado", "angela.reyes", "lorenzo.dizon", "daniel.ramirez", "sofia.medina"]) await setOpenToWork(await id(name), true);
    return added;
}
