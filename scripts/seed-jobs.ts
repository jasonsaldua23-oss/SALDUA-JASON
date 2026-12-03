// Demo jobs, saved jobs and applications (phase 6). Runs only while there are no jobs yet.
import { run, scalar } from "@/lib/db";
import type { SkillLevel } from "@/lib/constants";
import { buildSnapshot, matchFor, notifyStrongMatches } from "@/lib/jobs";
import { notifyUser } from "@/lib/notify";
import {
    createJob, findApplication, getJob, saveApplication, setApplicationStatus, setJobStatus, toggleSavedJob, type ApplicationStatus, type JobInput,
} from "@/models/job.model";
import { inviteToApply, setOpenToWork } from "@/models/hiring.model";
import { createPlan, getPlan, setPlanItemStatus } from "@/models/plan.model";
import { findUserById, findUserRowByEmail } from "@/models/user.model";

const id = async (name: string) => {
    const row = await findUserRowByEmail(`${name}@demo.skillbridge.test`);
    if (!row) throw new Error(`Demo account ${name} is missing; run the account seed first.`);
    return row.id;
}

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

type DemoJob = Omit<JobInput, "skills" | "closesOn"> & {
    key: string, poster: string, days: number, closesInDays?: number, closed?: boolean,
    skills: [name: string, level: SkillLevel, essential: boolean][],
};

const JOBS: DemoJob[] = [
    {
        key: "cnc", poster: "ramon.reyes", days: 6, closesInDays: 30, orgName: "Bulacan Precision Works", title: "CNC Machine Operator",
        description: "Run and monitor CNC lathes and milling machines on our day shift in Malolos.\n\n• Set up jobs from the work order and drawing\n• First-piece and in-process inspection with micrometers and gauges\n• Keep the cell clean and safe (5S)\n\nWe train you on our Haas machines. Free shuttle from Malolos crossing.",
        careerArea: "Manufacturing & Production", region: "Bulacan", location: "Malolos, Bulacan", workMode: "onsite", jobType: "full_time", minYears: 1,
        salary: "₱18,000 – ₱22,000 a month",
        skills: [["Machine operation", 2, true], ["Technical drawing interpretation", 2, true], ["Quality inspection", 1, true], ["5S and lean practices", 1, false]],
        credentials: [{ name: "DOLE 40-hour Basic OSH Training", mandatory: false }],
    },
    {
        key: "maintenance", poster: "ramon.reyes", days: 3, closesInDays: 21, orgName: "Bulacan Precision Works", title: "Maintenance Technician",
        description: "Keep our machine shop running: preventive maintenance rounds, electrical troubleshooting of machines and panels, and simple PLC fault finding with the maintenance lead.",
        careerArea: "Maintenance & Facilities", region: "Bulacan", location: "Malolos, Bulacan", workMode: "onsite", jobType: "full_time", minYears: 1,
        salary: "₱20,000 – ₱25,000 a month",
        skills: [["Preventive maintenance", 2, true], ["Electrical wiring and installation", 2, true], ["PLC programming", 1, true], ["Occupational safety and health practice", 2, false]],
        credentials: [{ name: "TESDA NC II, Electrical Installation and Maintenance", mandatory: true }, { name: "DOLE 40-hour Basic OSH Training", mandatory: false }],
    },
    {
        key: "smt", poster: "grace.tan", days: 9, closesInDays: 25, orgName: "Northlink Manufacturing Corp.", title: "Electronics Technician (SMT line)",
        description: "Troubleshoot and repair printed circuit assemblies that fail testing on our SMT line, and help the quality team find root causes.",
        careerArea: "Electrical & Electronics", region: "Pampanga", location: "Clark Freeport Zone, Pampanga", workMode: "onsite", jobType: "full_time", minYears: 0,
        salary: "₱17,000 – ₱20,000 a month",
        skills: [["Circuit troubleshooting", 2, true], ["Quality inspection", 2, true], ["5S and lean practices", 1, false], ["Technical report writing", 1, false]],
        credentials: [],
    },
    {
        key: "harness", poster: "grace.tan", days: 12, closesInDays: 40, orgName: "Northlink Manufacturing Corp.", title: "Production Intern, Wire Harness",
        description: "A three-month paid internship on our wire harness line for recent graduates. You rotate through cutting, crimping, assembly and testing.",
        careerArea: "Manufacturing & Production", region: "Pampanga", location: "Clark Freeport Zone, Pampanga", workMode: "onsite", jobType: "internship", minYears: 0,
        salary: "₱550 a day allowance",
        skills: [["Machine operation", 1, true], ["Teamwork", 1, false], ["5S and lean practices", 1, false]],
        credentials: [],
    },
    {
        key: "itsupport", poster: "paolo.cruz", days: 4, closesInDays: 28, orgName: "MetroTech IT Solutions", title: "IT Support Technician",
        description: "Be the friendly first line of IT support for our small-business clients: on-site and remote helpdesk, PC repair and imaging, and small office networks.",
        careerArea: "Computing & IT", region: "Metro Manila", location: "Quezon City", workMode: "hybrid", jobType: "full_time", minYears: 1,
        salary: "₱20,000 – ₱24,000 a month",
        skills: [["Technical support and helpdesk", 2, true], ["Hardware troubleshooting and repair", 2, true], ["Computer networking", 1, true], ["Workplace communication", 2, false]],
        credentials: [{ name: "TESDA NC II, Computer Systems Servicing", mandatory: false }],
    },
    {
        key: "network", poster: "paolo.cruz", days: 15, closesInDays: 20, orgName: "MetroTech IT Solutions", title: "Junior Network Technician",
        description: "Install and maintain structured cabling, switches and Wi-Fi for client offices. You will work with our senior network engineer.",
        careerArea: "Computing & IT", region: "Metro Manila", location: "Quezon City", workMode: "onsite", jobType: "full_time", minYears: 1,
        salary: "₱22,000 – ₱27,000 a month",
        skills: [["Computer networking", 2, true], ["Cybersecurity basics", 1, false], ["Hardware troubleshooting and repair", 1, false]],
        credentials: [{ name: "Networking certification (CCNA level)", mandatory: false }],
    },
    {
        key: "cad", poster: "carmela.ocampo", days: 2, closesInDays: 14, orgName: "Arkitekton Design Group", title: "CAD Drafter (6-month contract)",
        description: "Our team needs a drafter for a six-month residential project: floor plans, elevations and details in AutoCAD from architects' sketches. Remote, with a weekly call.",
        careerArea: "Drafting & Design", region: "Remote / hybrid", location: "Remote", workMode: "remote", jobType: "contract", minYears: 0,
        salary: "₱20,000 a month",
        skills: [["AutoCAD 2D drafting", 2, true], ["Technical drawing interpretation", 2, true], ["3D modeling", 1, false]],
        credentials: [],
    },
    {
        key: "webintern", poster: "paolo.cruz", days: 40, closed: true, orgName: "MetroTech IT Solutions", title: "Web Developer Intern",
        description: "Help build simple websites for our clients. (This internship has been filled.)",
        careerArea: "Computing & IT", region: "Metro Manila", location: "Quezon City", workMode: "hybrid", jobType: "internship", minYears: 0, salary: "",
        skills: [["Web front-end development", 1, true], ["PHP and MySQL development", 1, false]],
        credentials: [],
    },
];

// [applicant, job key, status, message from the employer, days ago]
const APPLICATIONS: [string, string, ApplicationStatus, string, number][] = [
    ["juan.delacruz", "itsupport", "shortlisted", "Thanks Juan! We'd like to schedule a short call this week.", 2],
    ["jerome.castillo", "cnc", "received", "", 4],
    ["mae.domingo", "cnc", "interview", "Interview on Monday, 9 AM at our Malolos plant. Please bring your TOR.", 5],
    ["kevin.bautista", "smt", "received", "", 6],
    ["bea.torres", "cad", "received", "", 1],
    ["mark.santos", "network", "not_selected", "We chose a candidate with more cabling experience. Thank you for applying!", 10],
];

export const seedJobs = async () => {
    if (((await scalar<number>("SELECT COUNT(*) FROM jobs")) ?? 0) > 0) return { jobs: 0, applications: 0 };
    const skillId = async (name: string) => (await scalar<number>("SELECT id FROM skills WHERE name = $1", [name]))!;

    const jobIds = new Map<string, number>();
    for (const { key, poster, days, closesInDays, closed, skills, ...fields } of JOBS) {
        const posterId = await id(poster);
        const mappedSkills = await Promise.all(skills.map(async ([name, level, essential]) => ({ skillId: await skillId(name), level, essential })));
        const jobId = await createJob(posterId, {
            ...fields, closesOn: closesInDays ? inDays(closesInDays) : null,
            skills: mappedSkills,
        });
        await run("UPDATE jobs SET created_at = $1, updated_at = $2 WHERE id = $3", [daysAgo(days), daysAgo(days), jobId]);
        if (closed) await setJobStatus(jobId, posterId, "closed");
        else await notifyStrongMatches(jobId);
        jobIds.set(key, jobId);
    }

    for (const [applicant, key, status, message, days] of APPLICATIONS) {
        const user = (await findUserById(await id(applicant)))!;
        const job = (await getJob(jobIds.get(key)!))!;
        await saveApplication(job.id, user.id, "", await buildSnapshot(user, await matchFor(user.id, job)));
        const application = (await findApplication(job.id, user.id))!;
        await run("UPDATE applications SET created_at = $1, updated_at = $2 WHERE id = $3", [daysAgo(days), daysAgo(days), application.id]);
        await notifyUser(job.posterId, { type: "application_received", actorId: user.id, entityType: "job", entityId: job.id, data: { title: job.title } });
        if (status !== "received") {
            await setApplicationStatus(application.id, status, message);
            await notifyUser(user.id, { type: "application_status", actorId: job.posterId, entityType: "job", entityId: job.id, data: { title: job.title, status } });
        }
    }

    // the showcase alumna has saved the maintenance job she is working toward
    await toggleSavedJob(await id("pia.aquino"), jobIds.get("maintenance")!);
    return { jobs: JOBS.length, applications: APPLICATIONS.length };
}

// Pia's development plan toward the maintenance job (phase 7), with her first step under way; runs while there are no plans
export const seedPlans = async () => {
    if (((await scalar<number>("SELECT COUNT(*) FROM plans")) ?? 0) > 0) return 0;
    const pia = await id("pia.aquino");
    const jobId = await scalar<number>("SELECT id FROM jobs WHERE title = 'Maintenance Technician' AND org_name = 'Bulacan Precision Works'");
    const job = jobId ? await getJob(jobId) : undefined;
    if (!job) return 0;
    const planId = await createPlan(pia, job, (await matchFor(pia, job)).gaps, 6);
    await run("UPDATE plans SET started_on = $1, created_at = $2, updated_at = $3 WHERE id = $4", [daysAgo(10).slice(0, 10), daysAgo(10), daysAgo(1), planId]);
    const [first, second] = (await getPlan(planId))!.items;
    if (first) await setPlanItemStatus(first.id, pia, "doing");
    if (second) await setPlanItemStatus(second.id, pia, "done");
    return 1;
}

// Jobs are posted by employers only. Databases seeded before that rule had the CAD drafter job under an alumnus:
// move it to the studio's employer account. Safe to run again.
export const fixDemoJobPosters = async () => {
    const employer = await findUserRowByEmail("carmela.ocampo@demo.skillbridge.test");
    if (!employer) return 0;
    return (await run(`
        UPDATE jobs SET poster_id = $1 WHERE org_name = 'Arkitekton Design Group' AND poster_id IN (SELECT id FROM users WHERE role != 'employer')
    `, [employer.id])).changes;
}

// open-to-opportunities graduates and an employer invitation (role features); runs while nobody has opted in yet
export const seedInvites = async () => {
    if (((await scalar<number>("SELECT COUNT(*) FROM profiles WHERE open_to_work = 1")) ?? 0) > 0) return 0;
    for (const name of ["pia.aquino", "juan.delacruz", "mark.santos", "liezel.flores", "andrea.lim", "mae.domingo", "bea.torres"]) {
        await setOpenToWork(await id(name), true);
    }
    const ramon = await id("ramon.reyes"), pia = await id("pia.aquino");
    const jobId = await scalar<number>("SELECT id FROM jobs WHERE title = 'Maintenance Technician' AND poster_id = $1", [ramon]);
    if (!jobId) return 0;
    await inviteToApply(jobId, pia, ramon);
    await notifyUser(pia, { type: "job_invite", actorId: ramon, entityType: "job", entityId: jobId, data: { title: "Maintenance Technician", org: "Bulacan Precision Works" } });
    return 1;
}
