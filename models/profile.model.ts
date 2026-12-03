import { one, pluck, run, scalar, tx } from "@/lib/db";
import { decryptField, encryptField } from "@/lib/encryption";
import { nowIso } from "@/lib/time";
import { listCertifications } from "./certification.model";
import { listEducation } from "./education.model";
import { listExperience } from "./experience.model";
import { listProjects } from "./project.model";
import { listUserSkills } from "./skill.model";
import type { UserRow } from "./user.model";

export interface IAlumniDetails {
    idNumber: string,
    school: string,
    program: string,         // degree program, e.g. "BS Nursing"
    gradYear: number,
}

export interface IEmployerDetails {
    orgName: string,
    industry: string,
    website: string,
    region: string,
    about: string,
    contactTitle: string,
}

// ---------- verification details (sent during onboarding) ----------

export const getAlumniDetails = async (userId: number) => {
    const row = await one<{ id_number: string | null, school: string | null, program: string | null, grad_year: number | null }>(
        "SELECT id_number, school, program, grad_year FROM profiles WHERE user_id = $1",
        [userId],
    );
    if (!row?.id_number || !row.program || !row.grad_year) return undefined;
    return { idNumber: decryptField(row.id_number), school: row.school ?? "", program: row.program, gradYear: row.grad_year } satisfies IAlumniDetails;
}

// the student ID number is stored encrypted (lib/encryption.ts)
export const saveAlumniDetails = async (userId: number, details: IAlumniDetails) => {
    await run(`
        INSERT INTO profiles (user_id, id_number, school, program, grad_year, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT(user_id) DO UPDATE SET
            id_number = excluded.id_number, school = excluded.school, program = excluded.program,
            grad_year = excluded.grad_year, updated_at = excluded.updated_at
    `, [userId, encryptField(details.idNumber), details.school, details.program, details.gradYear, nowIso()]);
}

export const getEmployerDetails = async (userId: number) => {
    const row = await one<{ org_name: string, industry: string, website: string, region: string, about: string, contact_title: string }>(
        "SELECT * FROM employer_profiles WHERE user_id = $1",
        [userId],
    );
    if (!row) return undefined;
    return {
        orgName: row.org_name, industry: row.industry, website: row.website,
        region: row.region, about: row.about, contactTitle: row.contact_title,
    } satisfies IEmployerDetails;
}

export const saveEmployerDetails = async (userId: number, details: IEmployerDetails) => {
    await run(`
        INSERT INTO employer_profiles (user_id, org_name, industry, website, region, about, contact_title, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT(user_id) DO UPDATE SET
            org_name = excluded.org_name, industry = excluded.industry, website = excluded.website, region = excluded.region,
            about = excluded.about, contact_title = excluded.contact_title, updated_at = excluded.updated_at
    `, [userId, details.orgName, details.industry, details.website, details.region, details.about, details.contactTitle, nowIso()]);
}

// ---------- personal and work details every graduate gives at sign-up ----------

export interface IGraduateDetails {
    birthDate: string,
    mobile: string,
    location: string,
    employmentStatus: string,
    jobTitle: string,
    employerName: string,
    careerGoal: string,
}

export const getGraduateDetails = async (userId: number) => {
    const row = await one<{
        birth_date: string | null, mobile: string | null, location: string, employment_status: string | null,
        job_title: string | null, employer_name: string | null, career_goal: string | null,
    }>(`
        SELECT birth_date, mobile, location, employment_status, job_title, employer_name, career_goal FROM profiles WHERE user_id = $1
    `, [userId]);
    if (!row?.birth_date) return undefined;
    return {
        birthDate: decryptField(row.birth_date), mobile: decryptField(row.mobile) ?? "", location: row.location, employmentStatus: row.employment_status ?? "",
        jobTitle: row.job_title ?? "", employerName: row.employer_name ?? "", careerGoal: row.career_goal ?? "",
    } satisfies IGraduateDetails;
}

export const saveGraduateDetails = async (userId: number, details: IGraduateDetails) => {
    await ensureProfileRow(userId);
    await run(`
        UPDATE profiles SET birth_date = $1, mobile = $2, location = $3, employment_status = $4,
               job_title = $5, employer_name = $6, career_goal = $7, updated_at = $8
        WHERE user_id = $9
    `, [
        encryptField(details.birthDate), encryptField(details.mobile), details.location, details.employmentStatus,
        details.jobTitle, details.employerName, details.careerGoal, nowIso(), userId,
    ]);
}

export const setHeadlineIfEmpty = async (userId: number, headline: string) => {
    await ensureProfileRow(userId);
    await run("UPDATE profiles SET headline = $1, updated_at = $2 WHERE user_id = $3 AND headline = ''", [headline.slice(0, 220), nowIso(), userId]);
}

// ---------- profile basics ----------

export interface IProfileBasics {
    headline: string,
    about: string,
    location: string,
    photoFileId: string | null,
    bannerFileId: string | null,
    noExperience: boolean,
    noCertifications: boolean,
}

const ensureProfileRow = async (userId: number) => {
    await run("INSERT INTO profiles (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING", [userId]);
}

export const getProfileBasics = async (userId: number): Promise<IProfileBasics> => {
    const row = await one<{
        headline: string, about: string, location: string, photo_file_id: string | null, banner_file_id: string | null,
        no_experience: number, no_certifications: number,
    }>(`
        SELECT headline, about, location, photo_file_id, banner_file_id, no_experience, no_certifications FROM profiles WHERE user_id = $1
    `, [userId]);
    return {
        headline: row?.headline ?? "", about: row?.about ?? "", location: row?.location ?? "",
        photoFileId: row?.photo_file_id ?? null, bannerFileId: row?.banner_file_id ?? null,
        noExperience: !!row?.no_experience, noCertifications: !!row?.no_certifications,
    };
}

export const updateIntro = async (userId: number, intro: { firstName: string, lastName: string, headline: string, location: string }) => {
    const now = nowIso();
    await tx(async () => {
        await run("UPDATE users SET first_name = $1, last_name = $2, updated_at = $3 WHERE id = $4", [intro.firstName, intro.lastName, now, userId]);
        await ensureProfileRow(userId);
        await run("UPDATE profiles SET headline = $1, location = $2, updated_at = $3 WHERE user_id = $4", [intro.headline, intro.location, now, userId]);
    });
}

export const updateAbout = async (userId: number, about: string) => {
    await ensureProfileRow(userId);
    await run("UPDATE profiles SET about = $1, updated_at = $2 WHERE user_id = $3", [about, nowIso(), userId]);
}

export const setProfileImage = async (userId: number, kind: "photo" | "banner", fileId: string | null) => {
    const column = kind === "photo" ? "photo_file_id" : "banner_file_id";
    return tx(async () => {
        await ensureProfileRow(userId);
        const previous = (await scalar<string | null>(`SELECT ${column} FROM profiles WHERE user_id = $1`, [userId])) ?? null;
        await run(`UPDATE profiles SET ${column} = $1, updated_at = $2 WHERE user_id = $3`, [fileId, nowIso(), userId]);
        return previous;
    });
}

export const setNoneYet = async (userId: number, section: "experience" | "certifications", none: boolean) => {
    await ensureProfileRow(userId);
    const column = section === "experience" ? "no_experience" : "no_certifications";
    await run(`UPDATE profiles SET ${column} = $1, updated_at = $2 WHERE user_id = $3`, [none ? 1 : 0, nowIso(), userId]);
}

// ---------- career preferences ----------

export const getCareerPreferences = async (userId: number) => {
    const [careerAreas, regions] = await Promise.all([
        pluck<string>("SELECT career_area FROM career_interests WHERE user_id = $1 ORDER BY career_area", [userId]),
        pluck<string>("SELECT region FROM preferred_regions WHERE user_id = $1 ORDER BY region", [userId]),
    ]);
    return { careerAreas, regions };
}

export const saveCareerPreferences = async (userId: number, careerAreas: string[], regions: string[]) => {
    await tx(async () => {
        await run("DELETE FROM career_interests WHERE user_id = $1", [userId]);
        await run("DELETE FROM preferred_regions WHERE user_id = $1", [userId]);
        for (const area of Array.from(new Set(careerAreas))) await run("INSERT INTO career_interests (user_id, career_area) VALUES ($1, $2) ON CONFLICT DO NOTHING", [userId, area]);
        for (const region of Array.from(new Set(regions))) await run("INSERT INTO preferred_regions (user_id, region) VALUES ($1, $2) ON CONFLICT DO NOTHING", [userId, region]);
    });
}

// ---------- the whole profile, for the profile page ----------

export const getFullProfile = async (user: Pick<UserRow, "id" | "role">) => {
    const [basics, alumni, employer, experience, education, skills, certifications, projects, preferences] = await Promise.all([
        getProfileBasics(user.id),
        user.role === "alumni" ? getAlumniDetails(user.id) : Promise.resolve(undefined),
        user.role === "employer" ? getEmployerDetails(user.id) : Promise.resolve(undefined),
        listExperience(user.id),
        listEducation(user.id),
        listUserSkills(user.id),
        listCertifications(user.id),
        listProjects(user.id),
        getCareerPreferences(user.id),
    ]);
    return { ...basics, alumni, employer, experience, education, skills, certifications, projects, preferences };
}

export type IFullProfile = Awaited<ReturnType<typeof getFullProfile>>;
