// Personal and work details for demo graduates who joined before the sign-up form asked for them (migration 014):
// date of birth, mobile number, employment, career goal, and career preferences when they had none.
// Only graduates without a date of birth are touched, so this is safe to run on any demo database.
import { all, one } from "@/lib/db";
import { CAREER_AREAS, type CareerArea } from "@/lib/constants";
import { hasJob } from "@/lib/personal";
import { getCareerPreferences, saveCareerPreferences, saveGraduateDetails } from "@/models/profile.model";

// the next step up in each career area, as a demo career goal
const GOALS: Record<CareerArea, string> = {
    "Accounting & Finance": "Senior Accountant",
    "Agriculture & Environment": "Agricultural Technologist",
    "Arts, Media & Communication": "Content Producer",
    "Business & Management": "HR Generalist",
    "Computing & IT": "Systems Administrator",
    "Construction & Civil Works": "Project Engineer",
    "Customer Service & BPO": "Team Leader",
    "Drafting & Design": "Senior CAD Drafter",
    "Education & Training": "Master Teacher",
    "Electrical & Electronics": "Licensed Electrician",
    "Engineering": "Design Engineer",
    "Healthcare & Nursing": "Senior Staff Nurse",
    "Hospitality & Tourism": "Front Office Supervisor",
    "Law, Government & Public Safety": "Police Officer",
    "Maintenance & Facilities": "Maintenance Supervisor",
    "Manufacturing & Production": "Production Supervisor",
    "Sales & Marketing": "Marketing Specialist",
    "Science & Laboratory": "Senior Medical Technologist",
    "Social & Community Services": "Guidance Counselor",
    "Transport & Logistics": "Logistics Coordinator",
};

// a likely career area from the degree program, for graduates who never chose one
const AREA_BY_PROGRAM: [keyword: RegExp, area: CareerArea][] = [
    [/electric|electronic/i, "Electrical & Electronics"], [/computer|information technology/i, "Computing & IT"],
    [/drafting|architecture/i, "Drafting & Design"], [/machine|mechanical/i, "Manufacturing & Production"],
    [/tourism|hospitality/i, "Hospitality & Tourism"], [/nursing|medical|pharmacy/i, "Healthcare & Nursing"],
    [/accountancy/i, "Accounting & Finance"], [/education/i, "Education & Training"], [/civil/i, "Construction & Civil Works"],
    [/criminology/i, "Law, Government & Public Safety"], [/psychology|social work/i, "Social & Community Services"],
    [/business|entrepreneur|office/i, "Business & Management"],
];

const pad = (n: number) => String(n).padStart(2, "0");

export const seedSignUpDetails = async () => {
    const graduates = await all<{ id: number, program: string, gradYear: number, location: string, status: string | null }>(`
        SELECT u.id, p.program, p.grad_year AS "gradYear", p.location, p.employment_status AS status
        FROM users u JOIN profiles p ON p.user_id = u.id
        WHERE u.role = 'alumni' AND p.birth_date IS NULL AND p.grad_year IS NOT NULL
    `);

    for (const graduate of graduates) {
        const job = await one<{ title: string, company: string }>(
            "SELECT title, company FROM experience WHERE user_id = $1 AND end_month IS NULL ORDER BY start_month DESC LIMIT 1",
            [graduate.id],
        );
        let status = graduate.status ?? (job ? "Employed, relevant field" : "Seeking employment");
        if (hasJob(status) && !job) status = "Seeking employment";

        const preferences = await getCareerPreferences(graduate.id);
        const guessed = AREA_BY_PROGRAM.find(([keyword]) => keyword.test(graduate.program))?.[1] ?? CAREER_AREAS[4];
        const areas = preferences.careerAreas.length > 0 ? preferences.careerAreas : [guessed];
        if (preferences.careerAreas.length === 0 || preferences.regions.length === 0) {
            await saveCareerPreferences(graduate.id, areas, preferences.regions.length > 0 ? preferences.regions : ["Bulacan"]);
        }

        // about 22 at graduation, with a birthday spread over the year
        const birthDate = `${graduate.gradYear - 22}-${pad(1 + (graduate.id * 7) % 12)}-${pad(1 + (graduate.id * 11) % 28)}`;
        await saveGraduateDetails(graduate.id, {
            birthDate,
            mobile: `+63917${String(1_000_000 + ((graduate.id * 7919) % 9_000_000))}`,
            location: graduate.location || "Malolos, Bulacan",
            employmentStatus: status,
            jobTitle: hasJob(status) && job ? job.title : "",
            employerName: hasJob(status) && job ? job.company : "",
            careerGoal: GOALS[areas[0] as CareerArea] ?? "A role in my field",
        });
    }
    return graduates.length;
}
