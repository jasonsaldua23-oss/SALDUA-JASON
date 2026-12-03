import { z } from "zod";
import { normalizeCredential } from "@/lib/catalogue";
import { CAREER_AREAS, EMPLOYMENT_TYPES, REGIONS, WORK_AREAS } from "@/lib/constants";
import { MONTH_PATTERN, currentMonth } from "@/lib/months";

const text = (max: number) => z.string().trim().max(max, `Use at most ${max.toLocaleString("en")} characters.`);
// optional fields may also be missing from the form altogether (e.g. "End" while "I currently work here" is ticked)
const optionalText = (max: number) => text(max).default("");
const required = (what: string, max: number) => text(max).min(1, `Enter ${what}.`);
const name = (label: string) => required(`your ${label}`, 60);

const url = text(300).refine((value) => value === "" || /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(value),
    "Enter a full address starting with http:// or https://.").default("");

const month = z.string().trim().regex(MONTH_PATTERN, "Choose a month.");
const optionalMonth = z.string().trim().refine((value) => value === "" || MONTH_PATTERN.test(value), "Choose a month.")
    .transform((value) => value || null).default(null);
const optionalYear = z.string().trim().refine((value) => value === "" || /^\d{4}$/.test(value), "Enter a 4-digit year.")
    .transform((value) => (value ? Number(value) : null)).default(null);

type Issue = { message: string, path: string[] };
const issue = (message: string, field: string): Issue => ({ message, path: [field] });

// checks shared by every "from ... to ..." pair of months
const monthRangeIssues = (start: string | null, end: string | null, endField: string, startField: string): Issue[] => {
    const now = currentMonth();
    const issues: Issue[] = [];
    if (start && start > now) issues.push(issue("This month has not happened yet.", startField));
    if (end && end > now) issues.push(issue("This month has not happened yet.", endField));
    if (start && end && end < start) issues.push(issue("The end cannot be before the start.", endField));
    return issues;
}

export const introSchema = z.object({
    firstName: name("first name"),
    lastName: name("last name"),
    headline: optionalText(220),
    location: optionalText(100),
});

export const aboutSchema = z.object({ about: optionalText(2600) });

export const experienceSchema = z.object({
    title: required("your job title", 100),
    company: required("the company or organization", 100),
    careerArea: z.enum(WORK_AREAS, { error: "Choose the career area." }),
    employmentType: z.enum(EMPLOYMENT_TYPES, { error: "Choose the type of work." }),
    location: optionalText(100),
    startMonth: month,
    current: z.literal("on").optional(),
    endMonth: optionalMonth,
    description: optionalText(2000),
}).superRefine((data, ctx) => {
    if (!data.current && !data.endMonth) ctx.addIssue({ code: "custom", ...issue("Choose when it ended, or tick \"I currently work here\".", "endMonth") });
    for (const found of monthRangeIssues(data.startMonth, data.current ? null : data.endMonth, "endMonth", "startMonth")) ctx.addIssue({ code: "custom", ...found });
}).transform(({ current, ...data }) => ({ ...data, endMonth: current ? null : data.endMonth }));

export const educationSchema = z.object({
    school: required("the school", 150),
    degree: required("the degree or course", 150),
    field: optionalText(150),
    startYear: optionalYear,
    endYear: optionalYear,
    description: optionalText(1000),
}).superRefine((data, ctx) => {
    if (data.startYear && data.endYear && data.endYear < data.startYear) ctx.addIssue({ code: "custom", ...issue("The end cannot be before the start.", "endYear") });
});

export const skillSchema = z.object({
    skillId: z.coerce.number({ error: "Choose a skill." }).int().positive("Choose a skill."),
    level: z.coerce.number({ error: "Choose your level." }).pipe(z.union([z.literal(1), z.literal(2), z.literal(3)], { error: "Choose your level." })),
});

export const certificationSchema = z.object({
    name: required("the certificate or licence name", 150).min(2, "Enter the certificate or licence name.")
        .refine((v) => normalizeCredential(v).length >= 2, "Include letters or numbers in the certificate or licence name."),
    issuer: optionalText(150),
    issuedMonth: optionalMonth,
    expiresMonth: optionalMonth,
    credentialRef: optionalText(100),
    url,
}).superRefine((data, ctx) => {
    if (data.issuedMonth && data.issuedMonth > currentMonth()) ctx.addIssue({ code: "custom", ...issue("This month has not happened yet.", "issuedMonth") });
    if (data.issuedMonth && data.expiresMonth && data.expiresMonth < data.issuedMonth) ctx.addIssue({ code: "custom", ...issue("It cannot expire before it was issued.", "expiresMonth") });
});

export const projectSchema = z.object({
    title: required("the project name", 150),
    description: optionalText(1000),
    url,
    startMonth: optionalMonth,
    endMonth: optionalMonth,
}).superRefine((data, ctx) => {
    for (const found of monthRangeIssues(data.startMonth, data.endMonth, "endMonth", "startMonth")) ctx.addIssue({ code: "custom", ...found });
});

export const preferencesSchema = z.object({
    careerAreas: z.array(z.enum(CAREER_AREAS)).transform((a) => Array.from(new Set(a))).pipe(z.array(z.enum(CAREER_AREAS)).max(CAREER_AREAS.length)),
    regions: z.array(z.enum(REGIONS)).transform((a) => Array.from(new Set(a))).pipe(z.array(z.enum(REGIONS)).max(REGIONS.length)),
});

// an item id sent with a form: missing means "add a new one"
export const optionalIdSchema = z.union([z.literal("").transform(() => undefined), z.coerce.number().int().positive()]).optional();
