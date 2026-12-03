import { z } from "zod";
import { normalizeCredential } from "@/lib/catalogue";
import { CAREER_AREAS, REGIONS } from "@/lib/constants";
import { isCalendarDate, manilaToday } from "@/lib/personal";

const text = (max: number) => z.string().trim().max(max, `Use at most ${max.toLocaleString("en")} characters.`);

const level = z.coerce.number().pipe(z.union([z.literal(1), z.literal(2), z.literal(3)], { error: "Choose a level." }));

export const jobSchema = z.object({
    title: text(120).min(3, "Enter the job title."),
    orgName: text(120).min(2, "Enter the organization's name."),
    description: text(5000).min(30, "Describe the job in at least 30 characters: duties, schedule, what you offer."),
    careerArea: z.enum(CAREER_AREAS, { error: "Choose the career area." }),
    region: z.enum(REGIONS, { error: "Choose where the job is." }),
    location: text(100).default(""),
    workMode: z.enum(["onsite", "hybrid", "remote"], { error: "Choose how the work is done." }),
    jobType: z.enum(["full_time", "part_time", "contract", "internship"], { error: "Choose the type of job." }),
    minYears: z.coerce.number({ error: "Enter a number of years (0 if none)." }).min(0, "Use 0 or more.").max(30, "Use 30 or fewer."),
    salary: text(100).default(""),
    closesOn: z.string().trim().default("")
        .refine((value) => value === "" || isCalendarDate(value), "Choose a valid date.")
        .refine((value) => value === "" || value >= manilaToday(), "The closing date cannot be in the past.")
        .transform((value) => value || null),
    skills: z.array(z.object({ skillId: z.coerce.number().int().positive(), level, essential: z.boolean() }))
        .min(1, "Add at least one skill the job needs.").max(15, "List at most 15 skills."),
    credentials: z.array(z.object({
        name: text(150).min(2, "Enter the credential's name.").refine((v) => normalizeCredential(v).length >= 2, "Include letters or numbers in the credential's name."),
        mandatory: z.boolean(),
    })).max(8, "List at most 8 credentials."),
}).superRefine((job, ctx) => {
    const skillIds = job.skills.map((skill) => skill.skillId);
    if (new Set(skillIds).size !== skillIds.length) ctx.addIssue({ code: "custom", message: "Each skill can be listed once.", path: ["skills"] });
    const names = job.credentials.map((credential) => normalizeCredential(credential.name));
    if (new Set(names).size !== names.length) ctx.addIssue({ code: "custom", message: "Each credential can be listed once.", path: ["credentials"] });
});

export type JobFormInput = z.input<typeof jobSchema>;

// the repeated rows of the job form, as parallel lists (blank rows are skipped)
export const jobInputFromForm = (formData: FormData) => {
    const field = (name: string) => formData.get(name) ?? undefined;
    const skillIds = formData.getAll("skillId").map(String), levels = formData.getAll("skillLevel").map(String), importance = formData.getAll("skillImportance").map(String);
    const credentialNames = formData.getAll("credentialName").map(String), credentialImportance = formData.getAll("credentialImportance").map(String);
    return {
        title: field("title"), orgName: field("orgName"), description: field("description"), careerArea: field("careerArea"), region: field("region"),
        location: field("location"), workMode: field("workMode"), jobType: field("jobType"), minYears: field("minYears"), salary: field("salary"),
        closesOn: field("closesOn"),
        skills: skillIds.map((skillId, i) => ({ skillId, level: levels[i], essential: importance[i] !== "preferred" })).filter((row) => row.skillId),
        credentials: credentialNames.map((name, i) => ({ name, mandatory: credentialImportance[i] === "required" })).filter((row) => row.name.trim()),
    };
}

export const applySchema = z.object({
    note: text(1000).default(""),
    consent: z.literal("on", { error: "Tick the box to agree to share these details with the employer." }),
});

export const applicationStatusSchema = z.object({
    status: z.enum(["received", "shortlisted", "interview", "not_selected", "hired"], { error: "Choose a status." }),
    message: text(500).default(""),
});
