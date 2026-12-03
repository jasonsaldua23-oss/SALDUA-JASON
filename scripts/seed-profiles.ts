// Demo profile content (phase 2). Pia Aquino is the showcase alumna, as in the Skillbridge 2.0 proposal's demo:
// OJT, a job outside her field and her current job, seven skills at different levels and two certificates.
import { scalar } from "@/lib/db";
import type { SkillLevel } from "@/lib/constants";
import { saveCertification } from "@/models/certification.model";
import { saveExperience, type IExperience } from "@/models/experience.model";
import { getProfileBasics, saveCareerPreferences, setNoneYet, updateAbout, updateIntro } from "@/models/profile.model";
import { saveProject } from "@/models/project.model";
import { setUserSkill } from "@/models/skill.model";
import { findUserRowByEmail } from "@/models/user.model";

type DemoProfile = {
    email: string,
    headline: string,
    location: string,
    about: string,
    experience?: Omit<IExperience, "id">[],
    noExperience?: boolean,
    skills?: [name: string, level: SkillLevel][],
    certifications?: { name: string, issuer: string, issuedMonth: string | null }[],
    noCertifications?: boolean,
    projects?: { title: string, description: string, startMonth: string | null, endMonth: string | null }[],
    preferences?: { careerAreas: string[], regions: string[] },
};

const PROFILES: DemoProfile[] = [
    {
        email: "pia.aquino@demo.skillbridge.test",
        headline: "Production Technician at Bulacan Precision Works · Machine Technology graduate",
        location: "Malolos, Bulacan",
        about: "Machine Technology graduate who enjoys setting up and running CNC and conventional machines, and finding why a part is out of tolerance.\n\nI am now building toward maintenance work: preventive maintenance schedules, basic PLC troubleshooting and safety.",
        experience: [
            { title: "Production Technician", company: "Bulacan Precision Works", careerArea: "Manufacturing & Production", employmentType: "Full-time", location: "Malolos, Bulacan", startMonth: "2024-01", endMonth: null, description: "Set up and run lathes and milling machines for automotive parts. First-piece inspection with micrometers and gauges. Keep the cell's 5S board up to date." },
            { title: "Sales Associate", company: "Robinsons Malolos", careerArea: "Other field", employmentType: "Part-time", location: "Malolos, Bulacan", startMonth: "2023-06", endMonth: "2023-12", description: "" },
            { title: "Machine Shop Trainee (OJT)", company: "Bulacan Precision Works", careerArea: "Manufacturing & Production", employmentType: "Internship / OJT", location: "Malolos, Bulacan", startMonth: "2023-01", endMonth: "2023-03", description: "240-hour OJT in the machine shop: lathe and milling operation under supervision." },
        ],
        skills: [
            ["Machine operation", 3], ["Quality inspection", 2], ["5S and lean practices", 2], ["Occupational safety and health practice", 2],
            ["Technical drawing interpretation", 2], ["Welding (SMAW)", 1], ["Teamwork", 3],
        ],
        certifications: [
            { name: "TESDA NC II, Shielded Metal Arc Welding", issuer: "TESDA", issuedMonth: "2022-11" },
            { name: "DOLE 40-hour Basic OSH Training", issuer: "DOLE", issuedMonth: "2024-02" },
        ],
        projects: [
            { title: "Capstone: motorized bench-top sheet metal bender", description: "Designed and built a small motorized bender for 1 mm sheet metal with a team of four. I machined the die and wrote the operating procedure.", startMonth: "2022-08", endMonth: "2023-05" },
        ],
        preferences: { careerAreas: ["Manufacturing & Production", "Maintenance & Facilities"], regions: ["Bulacan", "Metro Manila"] },
    },
    {
        email: "juan.delacruz@demo.skillbridge.test",
        headline: "IT Support Technician · Computer Technology graduate",
        location: "Meycauayan, Bulacan",
        about: "I keep computers and small office networks running. I like solving problems for people and want to grow into network administration.",
        experience: [
            { title: "IT Support Technician", company: "Meycauayan City Hall", careerArea: "Computing & IT", employmentType: "Contract", location: "Meycauayan, Bulacan", startMonth: "2024-07", endMonth: null, description: "Helpdesk for 120 staff, PC repair and imaging, LAN cabling and printer setup." },
        ],
        skills: [["Technical support and helpdesk", 3], ["Hardware troubleshooting and repair", 2], ["Computer networking", 2], ["Web front-end development", 1]],
        certifications: [{ name: "TESDA NC II, Computer Systems Servicing", issuer: "TESDA", issuedMonth: "2024-03" }],
        preferences: { careerAreas: ["Computing & IT"], regions: ["Bulacan", "Remote / hybrid"] },
    },
    {
        email: "carlo.mendoza@demo.skillbridge.test",
        headline: "Electrical Technology graduate",
        location: "Plaridel, Bulacan",
        about: "",
        noExperience: true,
        skills: [["Electrical wiring and installation", 2], ["Circuit troubleshooting", 1]],
        noCertifications: true,
    },
    {
        email: "ana.villanueva@demo.skillbridge.test",
        headline: "Drafting Technology graduate",
        location: "Guiguinto, Bulacan",
        about: "",
        skills: [["AutoCAD 2D drafting", 2], ["Technical drawing interpretation", 2], ["3D modeling", 1]],
    },
    {
        email: "ramon.reyes@demo.skillbridge.test",
        headline: "HR Officer at Bulacan Precision Works",
        location: "Malolos, Bulacan",
        about: "I look after hiring for our machine shop and assembly lines. We take OJT trainees from nearby schools every year.",
    },
    { email: "grace.tan@demo.skillbridge.test", headline: "Talent Acquisition Lead at Northlink Manufacturing Corp.", location: "San Fernando, Pampanga", about: "We hire electronics and electrical technicians for our SMT and harness lines." },
    { email: "carmela.ocampo@demo.skillbridge.test", headline: "Studio Manager at Arkitekton Design Group", location: "Quezon City", about: "We look for careful drafters who know AutoCAD standards and like learning 3D." },
    { email: "paolo.cruz@demo.skillbridge.test", headline: "Operations Head at MetroTech IT Solutions", location: "Quezon City", about: "We support 80+ small businesses. Always looking for patient, curious IT technicians." },
    ...([
        // email name, headline, location, skills, current job [title, company, area, start], interests, regions
        ["mark.santos", "Network Technician · Computer Technology graduate", "Malolos, Bulacan",
            [["Computer networking", 3], ["Technical support and helpdesk", 2], ["Cybersecurity basics", 1]],
            ["Network Technician", "MetroTech IT Solutions", "Computing & IT", "2023-02"], ["Computing & IT"], ["Bulacan", "Metro Manila"]],
        ["joy.ramos", "Junior Web Developer", "Baliwag, Bulacan",
            [["Web front-end development", 3], ["PHP and MySQL development", 2], ["Database administration", 1]],
            ["Junior Web Developer", "Pixel & Code Studio", "Computing & IT", "2022-06"], ["Computing & IT"], ["Remote / hybrid", "Bulacan"]],
        ["rico.garcia", "Electrician · Electrical Technology graduate", "Plaridel, Bulacan",
            [["Electrical wiring and installation", 3], ["Occupational safety and health practice", 2], ["Preventive maintenance", 2]],
            ["Building Electrician", "SM City Baliwag", "Maintenance & Facilities", "2021-01"], ["Electrical & Electronics", "Maintenance & Facilities"], ["Bulacan"]],
        ["liezel.flores", "Electrical Technology graduate", "Malolos, Bulacan",
            [["Electrical wiring and installation", 2], ["PLC programming", 1]], null, ["Electrical & Electronics"], ["Bulacan", "Pampanga"]],
        ["kevin.bautista", "Electronics Technician at Northlink Manufacturing", "Angeles, Pampanga",
            [["Circuit troubleshooting", 3], ["Quality inspection", 2], ["5S and lean practices", 2]],
            ["Electronics Technician", "Northlink Manufacturing Corp.", "Electrical & Electronics", "2022-08"], ["Electrical & Electronics"], ["Pampanga"]],
        ["andrea.lim", "Electronics Technology graduate", "Guiguinto, Bulacan",
            [["Circuit troubleshooting", 2], ["Technical report writing", 2]], null, ["Electrical & Electronics", "Manufacturing & Production"], ["Bulacan", "Metro Manila"]],
        ["paul.navarro", "CAD Drafter · Drafting Technology graduate", "Quezon City",
            [["AutoCAD 2D drafting", 3], ["3D modeling", 3], ["Technical drawing interpretation", 3]],
            ["Senior CAD Drafter", "Arkitekton Design Group", "Drafting & Design", "2020-03"], ["Drafting & Design"], ["Metro Manila", "Remote / hybrid"]],
        ["bea.torres", "Junior Draftsperson", "Malolos, Bulacan",
            [["AutoCAD 2D drafting", 2], ["Technical drawing interpretation", 2]],
            ["Junior Draftsperson", "Bulacan Builders Inc.", "Drafting & Design", "2024-01"], ["Drafting & Design"], ["Bulacan"]],
        ["jerome.castillo", "CNC Machinist", "Calumpit, Bulacan",
            [["Machine operation", 3], ["Quality inspection", 3], ["Technical drawing interpretation", 2]],
            ["CNC Machinist", "Bulacan Precision Works", "Manufacturing & Production", "2021-07"], ["Manufacturing & Production"], ["Bulacan"]],
        ["mae.domingo", "Machine Technology graduate", "Hagonoy, Bulacan",
            [["Machine operation", 2], ["Welding (SMAW)", 2]], null, ["Manufacturing & Production", "Maintenance & Facilities"], ["Bulacan", "Pampanga"]],
        ["nestor.pascual", "Maintenance Supervisor · mentor for new graduates", "Meycauayan, Bulacan",
            [["Preventive maintenance", 3], ["Electrical wiring and installation", 3], ["PLC programming", 2], ["Workplace communication", 3]],
            ["Maintenance Supervisor", "Bulacan Agro Foods", "Maintenance & Facilities", "2018-05"], ["Maintenance & Facilities", "Electrical & Electronics"], ["Bulacan"]],
        ["grace.villareal", "IT Manager", "Makati City",
            [["Computer networking", 3], ["Database administration", 3], ["Project documentation", 3], ["Workplace communication", 3]],
            ["IT Manager", "Pacific Logistics Inc.", "Computing & IT", "2019-09"], ["Computing & IT"], ["Metro Manila"]],
    ] as const).map(([name, headline, location, skills, job, careerAreas, regions]): DemoProfile => ({
        email: `${name}@demo.skillbridge.test`, headline, location, about: "",
        skills: skills.map(([skill, level]) => [skill, level as SkillLevel]),
        experience: job ? [{ title: job[0], company: job[1], careerArea: job[2], employmentType: "Full-time", location, startMonth: job[3], endMonth: null, description: "" }] : undefined,
        noExperience: !job,
        preferences: { careerAreas: [...careerAreas], regions: [...regions] },
    })),
];

// graduates of other programs, and the employers that hire them (added when Skillbridge opened to every program)
const job = (title: string, company: string, careerArea: string, location: string, startMonth: string, endMonth: string | null = null, description = ""): Omit<IExperience, "id"> =>
    ({ title, company, careerArea, employmentType: "Full-time", location, startMonth, endMonth, description });

const OTHER_FIELDS: DemoProfile[] = [
    {
        email: "maricel.santiago@demo.skillbridge.test", headline: "Staff Nurse · BS Nursing 2022", location: "Malolos, Bulacan",
        about: "Registered nurse on a medical-surgical ward. I care most about safe medication practice and clear handovers, and I want to grow into critical care.",
        experience: [job("Staff Nurse", "St. Martin Clinic and Hospital", "Healthcare & Nursing", "Malolos, Bulacan", "2023-02", null, "Care for 8 to 10 patients a shift on the medical-surgical ward. Charge nurse on weekends.")],
        skills: [["Patient assessment", 3], ["Medication administration", 3], ["Infection control", 2], ["Basic life support", 2], ["Health records documentation", 2]],
        certifications: [{ name: "PRC Registered Nurse license", issuer: "PRC", issuedMonth: "2022-12" }, { name: "Basic Life Support (BLS) certificate", issuer: "Philippine Red Cross", issuedMonth: "2025-05" }],
        preferences: { careerAreas: ["Healthcare & Nursing"], regions: ["Bulacan", "Metro Manila", "Overseas"] },
    },
    {
        email: "jasmine.cruz@demo.skillbridge.test", headline: "Accountant · CPA", location: "Quezon City",
        about: "CPA with three years in audit and in-house accounting. I enjoy cleaning up messy books and teaching new staff how to close the month.",
        experience: [
            job("Accountant", "MetroTech IT Solutions", "Accounting & Finance", "Quezon City", "2024-01"),
            job("Audit Associate", "Santos Navarro & Co.", "Accounting & Finance", "Makati City", "2021-11", "2023-12"),
        ],
        skills: [["Bookkeeping and financial records", 3], ["Financial statement preparation", 3], ["Tax compliance (BIR forms)", 2], ["Audit support", 3], ["Spreadsheet use", 3]],
        certifications: [{ name: "PRC Certified Public Accountant (CPA) license", issuer: "PRC", issuedMonth: "2021-10" }],
        preferences: { careerAreas: ["Accounting & Finance", "Business & Management"], regions: ["Metro Manila", "Remote / hybrid"] },
    },
    {
        email: "rafael.gonzales@demo.skillbridge.test", headline: "Mathematics Teacher · LPT", location: "Malolos, Bulacan",
        about: "High school math teacher. I make my own worksheets and like finding ways to make algebra less scary.",
        experience: [job("Mathematics Teacher", "St. Anne Learning Center", "Education & Training", "Malolos, Bulacan", "2021-06")],
        skills: [["Lesson planning", 3], ["Classroom management", 3], ["Learner assessment", 2], ["Instructional materials development", 3], ["Presentation skills", 2]],
        certifications: [{ name: "PRC Licensed Professional Teacher (LPT) license", issuer: "PRC", issuedMonth: "2021-03" }],
        preferences: { careerAreas: ["Education & Training"], regions: ["Bulacan"] },
    },
    {
        email: "kristine.mercado@demo.skillbridge.test", headline: "Front Desk Agent · Hospitality Management graduate", location: "Angeles, Pampanga",
        about: "Front desk agent who enjoys making guests feel at home. Looking for a bigger hotel where I can learn revenue and reservations.",
        experience: [job("Front Desk Agent", "Angeles Garden Inn", "Hospitality & Tourism", "Angeles, Pampanga", "2023-08")],
        skills: [["Front office operations", 2], ["Customer service (voice)", 2], ["English business communication", 2], ["Food and beverage service", 1]],
        certifications: [{ name: "TESDA NC II, Food and Beverage Services", issuer: "TESDA", issuedMonth: "2022-10" }],
        preferences: { careerAreas: ["Hospitality & Tourism", "Customer Service & BPO"], regions: ["Pampanga", "Overseas"] },
    },
    {
        email: "daniel.ramirez@demo.skillbridge.test", headline: "Security Officer · Registered Criminologist", location: "Malolos, Bulacan",
        about: "",
        experience: [job("Security Officer", "North Point Mall", "Law, Government & Public Safety", "Malolos, Bulacan", "2023-01")],
        skills: [["Incident report writing", 3], ["Security and loss prevention", 2], ["Public records management", 1], ["Leadership", 1]],
        certifications: [{ name: "PRC Registered Criminologist license", issuer: "PRC", issuedMonth: "2023-03" }],
        preferences: { careerAreas: ["Law, Government & Public Safety"], regions: ["Bulacan", "Metro Manila"] },
    },
    {
        email: "patricia.lopez@demo.skillbridge.test", headline: "Digital Marketing Associate", location: "Quezon City",
        about: "I plan and write social media campaigns for small brands, and track what actually brings in customers.",
        experience: [job("Digital Marketing Associate", "Pixel & Code Studio", "Sales & Marketing", "Quezon City", "2021-08")],
        skills: [["Digital marketing", 3], ["Social media content creation", 3], ["Copywriting", 2], ["Market research", 2], ["Graphic design", 1]],
        noCertifications: true,
        preferences: { careerAreas: ["Sales & Marketing", "Arts, Media & Communication"], regions: ["Metro Manila", "Remote / hybrid"] },
    },
    {
        email: "miguel.soriano@demo.skillbridge.test", headline: "Site Engineer · Registered Civil Engineer", location: "San Jose del Monte, Bulacan",
        about: "Site engineer on mid-rise buildings. I help new engineers pass the board exam and survive their first project.",
        experience: [job("Site Engineer", "Tierra Builders Inc.", "Construction & Civil Works", "Quezon City", "2020-02")],
        skills: [["Construction site supervision", 3], ["Quantity surveying and cost estimates", 3], ["Structural plan reading", 3], ["Construction safety", 3], ["Engineering calculations and design", 2]],
        certifications: [{ name: "PRC Registered Civil Engineer license", issuer: "PRC", issuedMonth: "2019-12" }],
        preferences: { careerAreas: ["Construction & Civil Works", "Engineering"], regions: ["Metro Manila", "Bulacan"] },
    },
    {
        email: "angela.reyes@demo.skillbridge.test", headline: "BS Psychology graduate", location: "Guiguinto, Bulacan",
        about: "Fresh psychology graduate interested in recruitment and employee wellbeing.",
        noExperience: true, noCertifications: true,
        skills: [["Psychological testing support", 2], ["Counseling and guidance", 1], ["Human resource administration", 1], ["Data analysis and statistics", 2]],
        projects: [{ title: "Thesis: work stress among BPO agents in Central Luzon", description: "Survey of 210 agents with my thesis group. I ran the statistics and wrote the results chapter.", startMonth: "2024-08", endMonth: "2025-04" }],
        preferences: { careerAreas: ["Social & Community Services", "Business & Management"], regions: ["Bulacan", "Metro Manila"] },
    },
    {
        email: "lorenzo.dizon@demo.skillbridge.test", headline: "Technical Support Representative · BSIT graduate", location: "San Fernando, Pampanga",
        about: "",
        experience: [job("Technical Support Representative", "Northbay Teleservices", "Customer Service & BPO", "San Fernando, Pampanga", "2023-09")],
        skills: [["Customer service (voice)", 3], ["Chat and email support", 2], ["Ticketing and CRM tools", 2], ["English business communication", 3], ["Technical support and helpdesk", 2]],
        preferences: { careerAreas: ["Customer Service & BPO", "Computing & IT"], regions: ["Pampanga", "Remote / hybrid"] },
    },
    {
        email: "sofia.medina@demo.skillbridge.test", headline: "Medical Technologist", location: "Malolos, Bulacan",
        about: "",
        experience: [job("Medical Technologist", "Malolos Diagnostic Center", "Science & Laboratory", "Malolos, Bulacan", "2024-02")],
        skills: [["Laboratory testing and analysis", 3], ["Specimen collection and processing", 3], ["Laboratory safety and quality control", 2], ["Data analysis and statistics", 1]],
        certifications: [{ name: "PRC Registered Medical Technologist license", issuer: "PRC", issuedMonth: "2023-09" }],
        preferences: { careerAreas: ["Science & Laboratory", "Healthcare & Nursing"], regions: ["Bulacan", "Overseas"] },
    },
    {
        email: "nicole.fernandez@demo.skillbridge.test", headline: "BS Tourism Management graduate", location: "Hagonoy, Bulacan", about: "",
        skills: [["Tour and travel arrangements", 2], ["Front office operations", 1]],
    },
    { email: "teresa.manalo@demo.skillbridge.test", headline: "HR Manager at Bulacan Riverside Hospital", location: "Malolos, Bulacan", about: "We hire nurses, medical technologists and allied health staff all year." },
    { email: "victor.lim@demo.skillbridge.test", headline: "Managing Partner at Reyes & Lim CPAs", location: "Makati City", about: "We take audit interns every summer and hire junior accountants who like detail." },
    { email: "joanna.pineda@demo.skillbridge.test", headline: "Recruitment Lead at BrightPath Contact Solutions", location: "Clark Freeport Zone, Pampanga", about: "Graduates of any program are welcome. We train you." },
    { email: "arturo.valdez@demo.skillbridge.test", headline: "School Principal at Bulacan Hills Academy", location: "Plaridel, Bulacan", about: "" },
    { email: "elena.sy@demo.skillbridge.test", headline: "HR and Training Manager at Clark Vista Hotel", location: "Clark Freeport Zone, Pampanga", about: "" },
    { email: "ronaldo.santos@demo.skillbridge.test", headline: "Project Manager at Tierra Builders Inc.", location: "Quezon City", about: "" },
];

// fills a demo profile only while it is untouched, so edits made while trying the app are kept
export const seedProfiles = async () => {
    const skillId = async (name: string) => (await scalar<number>("SELECT id FROM skills WHERE name = $1", [name]))!;
    let filled = 0;

    for (const demo of [...PROFILES, ...OTHER_FIELDS]) {
        const user = await findUserRowByEmail(demo.email);
        if (!user || (await getProfileBasics(user.id)).headline) continue;

        await updateIntro(user.id, { firstName: user.first_name, lastName: user.last_name, headline: demo.headline, location: demo.location });
        await updateAbout(user.id, demo.about);
        for (const job of demo.experience ?? []) await saveExperience(user.id, job);
        if (demo.noExperience) await setNoneYet(user.id, "experience", true);
        for (const [name, level] of demo.skills ?? []) await setUserSkill(user.id, await skillId(name), level);
        for (const cert of demo.certifications ?? []) await saveCertification(user.id, { ...cert, expiresMonth: null, credentialRef: "", url: "" });
        if (demo.noCertifications) await setNoneYet(user.id, "certifications", true);
        for (const project of demo.projects ?? []) await saveProject(user.id, { ...project, url: "" });
        if (demo.preferences) await saveCareerPreferences(user.id, demo.preferences.careerAreas, demo.preferences.regions);
        filled++;
    }
    return filled;
}
