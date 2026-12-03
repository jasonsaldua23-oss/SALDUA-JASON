// npm run seed: load sample data so the app can be demonstrated straight away.
// Each phase adds its own section; every section is safe to run twice.
import { seedCatalogue } from "@/lib/catalogue";
import { closeDb, ensureReady, run, scalar } from "@/lib/db";
import { createAccount } from "@/lib/auth/service";
import { setTwoFactorPolicy } from "@/lib/auth/two-factor";
import type { Role } from "@/lib/constants";
import { saveAlumniDetails, saveEmployerDetails, type IAlumniDetails, type IEmployerDetails } from "@/models/profile.model";
import { findUserRowByEmail, markSubmitted, setVerificationDecision } from "@/models/user.model";
import { fixDemoJobPosters, seedInvites, seedJobs, seedPlans } from "./seed-jobs";
import { seedOtherFields } from "./seed-fields";
import { seedCampus } from "./seed-campus";
import { seedMentorship } from "./seed-mentorship";
import { seedProfiles } from "./seed-profiles";
import { seedSignUpDetails } from "./seed-signup-details";
import { seedMessages, seedSocial } from "./seed-social";
import { seedResearch } from "./seed-research";

export const DEMO_PASSWORD = "Skillbridge2026";
const MENESES = "Bulacan State University – Meneses Campus";
const BULSU_MALOLOS = "Bulacan State University – Malolos Campus";
const bit = (major: string) => `Bachelor of Industrial Technology – ${major}`;

const demoEmail = (first: string, last: string) => `${first}.${last}`.toLowerCase().replace(/[^a-z.]/g, "") + "@demo.skillbridge.test";

type DemoAccount = {
    role: Exclude<Role, "admin">,
    firstName: string,
    lastName: string,
    verified: boolean,               // true: approved by career services; false: waiting in the queue
    alumni?: IAlumniDetails,
    employer?: IEmployerDetails,
};

const ACCOUNTS: DemoAccount[] = [
    { role: "alumni", firstName: "Pia", lastName: "Aquino", verified: true, alumni: { idNumber: "2019-00418", school: MENESES, program: bit("Machine Technology"), gradYear: 2023 } },
    { role: "alumni", firstName: "Juan", lastName: "Dela Cruz", verified: true, alumni: { idNumber: "2020-01127", school: MENESES, program: bit("Computer Technology"), gradYear: 2024 } },
    {
        role: "employer", firstName: "Ramon", lastName: "Reyes", verified: true, employer: {
            orgName: "Bulacan Precision Works", industry: "Manufacturing", website: "https://precisionworks.example", region: "Bulacan",
            about: "Machined parts and assemblies for automotive and electronics customers.", contactTitle: "HR Officer",
        },
    },
    { role: "alumni", firstName: "Carlo", lastName: "Mendoza", verified: false, alumni: { idNumber: "2017-00733", school: MENESES, program: bit("Electrical Technology"), gradYear: 2021 } },
    { role: "alumni", firstName: "Ana", lastName: "Villanueva", verified: false, alumni: { idNumber: "2021-00256", school: MENESES, program: bit("Drafting Technology"), gradYear: 2025 } },
    { role: "alumni", firstName: "Nicole", lastName: "Fernandez", verified: false, alumni: { idNumber: "2021-04410", school: "Bulacan State University – Hagonoy Campus", program: "BS Tourism Management", gradYear: 2025 } },
    {
        role: "employer", firstName: "Liza", lastName: "Bautista", verified: false, employer: {
            orgName: "Northgate Electrical Services", industry: "Electrical contracting", website: "", region: "Pampanga",
            about: "", contactTitle: "Operations Manager",
        },
    },
    {
        role: "employer", firstName: "Grace", lastName: "Tan", verified: true, employer: {
            orgName: "Northlink Manufacturing Corp.", industry: "Electronics manufacturing", website: "https://northlink.example", region: "Pampanga",
            about: "Contract manufacturer of printed circuit assemblies and wire harnesses.", contactTitle: "Talent Acquisition Lead",
        },
    },
    {
        role: "employer", firstName: "Paolo", lastName: "Cruz", verified: true, employer: {
            orgName: "MetroTech IT Solutions", industry: "IT services", website: "https://metrotech.example", region: "Metro Manila",
            about: "Managed IT support and network installation for small and medium businesses.", contactTitle: "Operations Head",
        },
    },
    {
        role: "employer", firstName: "Carmela", lastName: "Ocampo", verified: true, employer: {
            orgName: "Arkitekton Design Group", industry: "Architecture and design", website: "https://arkitekton.example", region: "Metro Manila",
            about: "Residential and commercial design studio. We hire drafting and architecture graduates as CAD drafters.", contactTitle: "Studio Manager",
        },
    },
    // employers outside manufacturing and IT
    ...([
        ["Teresa", "Manalo", "Bulacan Riverside Hospital", "Hospital and health care", "Bulacan", "HR Manager", "A 200-bed general hospital in Malolos."],
        ["Victor", "Lim", "Reyes & Lim CPAs", "Accounting and audit services", "Metro Manila", "Managing Partner", "Audit, tax and bookkeeping for small and medium businesses."],
        ["Joanna", "Pineda", "BrightPath Contact Solutions", "BPO and customer support", "Pampanga", "Recruitment Lead", "Customer support for telecom and e-commerce clients, from Clark."],
        ["Arturo", "Valdez", "Bulacan Hills Academy", "Private school (K to 12)", "Bulacan", "School Principal", "A K to 12 school in Plaridel with 1,200 learners."],
        ["Elena", "Sy", "Clark Vista Hotel", "Hotel and hospitality", "Pampanga", "HR and Training Manager", "A 180-room business hotel in Clark Freeport Zone."],
        ["Ronaldo", "Santos", "Tierra Builders Inc.", "Construction", "Metro Manila", "Project Manager", "General contractor for mid-rise residential and commercial buildings."],
    ] as const).map(([firstName, lastName, orgName, industry, region, contactTitle, about]): DemoAccount => ({
        role: "employer", firstName, lastName, verified: true, employer: { orgName, industry, website: "", region, about, contactTitle },
    })),
    // graduates of other programs and schools
    ...([
        ["Maricel", "Santiago", BULSU_MALOLOS, "BS Nursing", 2022], ["Jasmine", "Cruz", "Polytechnic University of the Philippines", "BS Accountancy", 2021],
        ["Rafael", "Gonzales", BULSU_MALOLOS, "Bachelor of Secondary Education – Mathematics", 2020],
        ["Kristine", "Mercado", "Holy Angel University", "BS Hospitality Management", 2023], ["Daniel", "Ramirez", BULSU_MALOLOS, "BS Criminology", 2022],
        ["Patricia", "Lopez", "Bulacan State University – Sarmiento Campus", "BS Business Administration – Marketing Management", 2021],
        ["Miguel", "Soriano", BULSU_MALOLOS, "BS Civil Engineering", 2019], ["Angela", "Reyes", BULSU_MALOLOS, "BS Psychology", 2025],
        ["Lorenzo", "Dizon", MENESES, "BS Information Technology", 2023], ["Sofia", "Medina", "Centro Escolar University – Malolos", "BS Medical Technology", 2023],
    ] as const).map(([firstName, lastName, school, program, gradYear], i): DemoAccount => ({
        role: "alumni", firstName, lastName, verified: true,
        alumni: { idNumber: `${gradYear - 4}-${String(2100 + i * 53).padStart(5, "0")}`, school, program, gradYear },
    })),
    // more verified BIT alumni across majors and batches, so the network and directory have people in them
    ...([
        ["Mark", "Santos", "Computer Technology", 2022], ["Joy", "Ramos", "Computer Technology", 2021],
        ["Rico", "Garcia", "Electrical Technology", 2020], ["Liezel", "Flores", "Electrical Technology", 2023],
        ["Kevin", "Bautista", "Electronics Technology", 2022], ["Andrea", "Lim", "Electronics Technology", 2024],
        ["Paul", "Navarro", "Drafting Technology", 2019], ["Bea", "Torres", "Drafting Technology", 2023],
        ["Jerome", "Castillo", "Machine Technology", 2021], ["Mae", "Domingo", "Machine Technology", 2024],
        ["Nestor", "Pascual", "Electrical Technology", 2015], ["Grace", "Villareal", "Computer Technology", 2018],
    ] as const).map(([firstName, lastName, major, gradYear], i): DemoAccount => ({
        role: "alumni", firstName, lastName, verified: true,
        alumni: { idNumber: `${gradYear - 4}-${String(500 + i * 37).padStart(5, "0")}`, school: MENESES, program: bit(major), gradYear },
    })),
];

const seedAccounts = async () => {
    const adminEmail = "careers@demo.skillbridge.test";
    let admin = await findUserRowByEmail(adminEmail);
    if (!admin) {
        await createAccount({ role: "admin", firstName: "Career", lastName: "Services", email: adminEmail, password: DEMO_PASSWORD, status: "active", emailVerified: true });
        admin = (await findUserRowByEmail(adminEmail))!;
    }

    let created = 0, restored = 0;
    for (const account of ACCOUNTS) {
        const email = demoEmail(account.firstName, account.lastName);
        const existing = await findUserRowByEmail(email);
        // an existing demo account is left alone, unless it is stuck before sending its details
        // (e.g. a former student demo account that migration 003 turned into an alumni account)
        if (existing && existing.status !== "onboarding") continue;

        // same path as a real person: confirmed email, details sent, then (for some) approved
        const userId = existing?.id
            ?? await createAccount({ ...account, email, password: DEMO_PASSWORD, status: "onboarding", emailVerified: true });
        if (account.alumni) await saveAlumniDetails(userId, account.alumni);
        if (account.employer) await saveEmployerDetails(userId, account.employer);
        await markSubmitted(userId);
        if (account.verified) await setVerificationDecision(userId, admin.id, "active");
        if (existing) restored++; else created++;
    }
    return { adminEmail, created, restored };
}

const main = async () => {
    try {
        await ensureReady();

        await seedCatalogue();
        const count = async (table: string) => (await scalar<number>(`SELECT COUNT(*) FROM ${table}`)) ?? 0;
        console.log(`Catalogue: ${await count("skills")} skills, ${await count("credentials")} credentials.`);

        const { adminEmail, created, restored } = await seedAccounts();
        console.log(`Accounts: ${created} demo account(s) added, ${restored} restored, ${await count("users")} in total.`);
        console.log(`  Admin: ${adminEmail}  ·  every demo password: ${DEMO_PASSWORD}`);
        console.log(`  Others: firstname.lastname@demo.skillbridge.test (e.g. pia.aquino@demo.skillbridge.test)`);

        console.log(`Profiles: ${await seedProfiles()} demo profile(s) filled in.`);

        const social = await seedSocial();
        console.log(`Social: ${social.connections} connection(s), ${social.posts} post(s) added.`);
        console.log(`Messages: ${await seedMessages()} conversation(s) added.`);

        const jobs = await seedJobs();
        await fixDemoJobPosters();
        console.log(`Jobs: ${jobs.jobs} job(s) and ${jobs.applications} application(s) added.`);
        console.log(`Plans: ${await seedPlans()} development plan(s) added.`);
        console.log(`Invitations: ${await seedInvites()} employer invitation(s) added.`);
        console.log(`Mentorship: ${await seedMentorship()} mentorship(s) added.`);
        console.log(`Campus: ${await seedCampus()} announcement(s), event(s) and tracer response(s) added.`);

        const fields = await seedOtherFields();
        console.log(`Other fields: ${fields.jobs} job(s), ${fields.applications} application(s), ${fields.posts} post(s), ${fields.connections} connection(s), ${fields.mentors} mentor(s) and ${fields.tracer} tracer response(s) added.`);

        // last, so employment comes from the tracer answers and work history added above
        console.log(`Sign-up details: ${await seedSignUpDetails()} graduate(s) given a date of birth, mobile number, employment and career goal.`);

        // after everything else, because the evaluation compares graduates with the jobs above
        const research = await seedResearch();
        if (research) {
            console.log(`Staff: ${research.staff} account(s) added (faculty@demo.skillbridge.test, reviewer.santos@ and reviewer.cruz@demo.skillbridge.test).`);
            console.log(`Evaluation: ${research.consent} graduate(s) joined, ${research.checks} understanding check(s), ${research.feedback} questionnaire(s), ${research.cases} case(s), ${research.ratings} rating(s).`);
            console.log(`Also: ${research.proofs} certificate proof(s), ${research.invites} employer invitation(s), ${research.rsvps} event RSVP(s).`);
        }

        await setTwoFactorPolicy("optional");
        const disabled = (await run("UPDATE users SET two_factor_enabled = 0 WHERE email LIKE '%@demo.skillbridge.test'")).changes;
        console.log(`Two-step sign-in: policy set to optional, turned off for ${disabled} demo account(s).`);
    } finally {
        await closeDb();
    }
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
