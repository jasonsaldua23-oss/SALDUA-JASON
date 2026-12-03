import { z } from "zod";
import { CAREER_AREAS, EMPLOYMENT_STATUSES, REGIONS } from "@/lib/constants";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/auth/policy";
import { MAX_AGE, MIN_AGE, ageOn, hasJob, isCalendarDate, manilaToday, normalizeMobile } from "@/lib/personal";

const email = z.string().trim().toLowerCase().max(254, "Use a shorter email address.")
    .pipe(z.email("Enter a valid email address."));

export const passwordSchema = z.string()
    .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters.`)
    .max(PASSWORD_MAX_LENGTH, `Use at most ${PASSWORD_MAX_LENGTH} characters.`)
    // Fix: bcrypt truncates after 72 UTF-8 bytes, including multibyte characters.
    .refine((value) => new TextEncoder().encode(value).length <= PASSWORD_MAX_LENGTH, "Use at most 72 UTF-8 bytes for your password.")
    .regex(/[A-Za-z]/, "Include at least one letter.")
    .regex(/\d/, "Include at least one number.");

const name = (label: string) => z.string().trim().min(1, `Enter your ${label}.`).max(60, `Use at most 60 characters for your ${label}.`);

export const signupSchema = z.object({
    role: z.enum(["alumni", "employer"], { error: "Choose how you will use Skillbridge." }),
    firstName: name("first name"),
    lastName: name("last name"),
    email,
    password: passwordSchema,
    consent: z.literal("on", { error: "You need to agree to continue." }),
});

// career services adds faculty and research reviewers; nobody can sign up as one
const staffName = (label: string) => z.string().trim().min(1, `Enter the ${label}.`).max(60, `Use at most 60 characters for the ${label}.`);
export const staffAccountSchema = z.object({
    role: z.enum(["faculty", "reviewer"], { error: "Choose the kind of account." }),
    firstName: staffName("first name"),
    lastName: staffName("last name"),
    email,
});

export const loginSchema = z.object({
    email: z.string().trim().min(1, "Enter your email address."),
    password: z.string().min(1, "Enter your password."),
});

export const forgotPasswordSchema = z.object({ email });

const confirmMatches = (data: { password: string, confirmPassword: string }) => data.password === data.confirmPassword;

export const resetPasswordSchema = z.object({
    password: passwordSchema,
    confirmPassword: z.string(),
}).refine(confirmMatches, { error: "The passwords do not match.", path: ["confirmPassword"] });

export const changePasswordSchema = z.object({
    currentPassword: z.string().min(1, "Enter your current password."),
    password: passwordSchema,
    confirmPassword: z.string(),
}).refine(confirmMatches, { error: "The passwords do not match.", path: ["confirmPassword"] });

// what graduates send for verification; they must already have graduated (any school, any degree program)
export const alumniDetailsSchema = (currentYear = new Date().getFullYear()) => {
    const min = 1970, max = currentYear;
    return z.object({
        idNumber: z.string().trim().min(3, "Enter your ID number.").max(30, "Use at most 30 characters.")
            .regex(/^[A-Za-z0-9-]+$/, "Use letters, numbers and dashes only."),
        school: z.string().trim().min(3, "Enter the school you graduated from.").max(150, "Use at most 150 characters."),
        program: z.string().trim().min(2, "Enter your degree program.").max(120, "Use at most 120 characters."),
        gradYear: z.coerce.number({ error: "Enter a year." }).int("Enter a whole year.")
            .min(min, `Enter a year from ${min} to ${max}.`).max(max, `Enter a year from ${min} to ${max}.`),
    });
}

// ---------- what every graduate must give at sign-up, in three parts (the form checks each part before moving on) ----------

const isoDate = (label: string) => z.string().trim().min(1, `Enter your ${label}.`).refine(isCalendarDate, "Enter a real date.");

// part 1: about you
export const personalDetailsSchema = (today = manilaToday()) => z.object({
    firstName: name("first name"),
    lastName: name("last name"),
    birthDate: isoDate("date of birth")
        .refine((value) => !isCalendarDate(value) || ageOn(value, today) >= MIN_AGE, `You need to be at least ${MIN_AGE} years old to join.`)
        .refine((value) => !isCalendarDate(value) || ageOn(value, today) <= MAX_AGE, "Check the year you were born."),
    mobile: z.string().trim().min(1, "Enter your mobile number.")
        .refine((value) => value === "" || normalizeMobile(value) !== null, "Enter a mobile number like 0917 123 4567, or +country code if abroad.")
        .transform((value) => normalizeMobile(value) ?? value),
    location: z.string().trim().min(3, "Enter your city or municipality, and province.").max(120, "Use at most 120 characters."),
});

// part 2: education is alumniDetailsSchema above (school, degree program, year, ID number)

// part 3: work and career goals
export const MAX_CAREER_AREAS = 3;

const employmentFields = {
    employmentStatus: z.enum(EMPLOYMENT_STATUSES, { error: "Choose your present employment status." }),
    // not sent at all when the graduate is not working (the boxes are hidden), so missing means empty
    jobTitle: z.string().trim().max(100, "Use at most 100 characters.").default(""),
    employerName: z.string().trim().max(120, "Use at most 120 characters.").default(""),
    careerGoal: z.string().trim().min(2, "Enter the job you are aiming for.").max(100, "Use at most 100 characters."),
};

type Employment = { employmentStatus: string, jobTitle: string, employerName: string };

// the present job is needed only from graduates who are working. Runs even when other fields have problems,
// so every missing answer shows at once.
const requireJobWhenWorking = (data: Employment, ctx: z.RefinementCtx) => {
    if (!hasJob(data.employmentStatus)) return;
    const selfEmployed = data.employmentStatus === "Self-employed";
    if (data.jobTitle.length < 2) {
        ctx.addIssue({ code: "custom", path: ["jobTitle"], message: selfEmployed ? "Enter the work you do." : "Enter your job title." });
    }
    if (data.employerName.length < 2) {
        ctx.addIssue({ code: "custom", path: ["employerName"], message: selfEmployed ? "Enter your business name, or Freelance." : "Enter your employer's name." });
    }
}

// a job typed before switching to "looking for work" is not kept
const dropJobUnlessWorking = <T extends Employment>(data: T): T => hasJob(data.employmentStatus) ? data : { ...data, jobTitle: "", employerName: "" };

export const workDetailsSchema = z.object({
    ...employmentFields,
    careerAreas: z.array(z.enum(CAREER_AREAS), { error: "Choose at least one career area." })
        .transform((a) => Array.from(new Set(a)))
        .pipe(z.array(z.enum(CAREER_AREAS)).min(1, "Choose at least one career area.").max(MAX_CAREER_AREAS, `Choose up to ${MAX_CAREER_AREAS} career areas.`)),
    regions: z.array(z.enum(REGIONS), { error: "Choose at least one place." })
        .transform((a) => Array.from(new Set(a)))
        .pipe(z.array(z.enum(REGIONS)).min(1, "Choose at least one place you want to work.")),
}).superRefine(requireJobWhenWorking).transform(dropJobUnlessWorking);

// the same details, kept up to date later in Settings (names, school and career preferences are edited elsewhere)
export const myDetailsSchema = (today = manilaToday()) => {
    const { birthDate, mobile, location } = personalDetailsSchema(today).shape;
    return z.object({ birthDate, mobile, location, ...employmentFields }).superRefine(requireJobWhenWorking).transform(dropJobUnlessWorking);
}

export type PersonalDetails = z.infer<ReturnType<typeof personalDetailsSchema>>;
export type WorkDetails = z.infer<typeof workDetailsSchema>;
export type GraduateSignUp = { personal: PersonalDetails, education: z.infer<ReturnType<typeof alumniDetailsSchema>>, work: WorkDetails };

// The three parts checked together, as the server does when the form is sent. Errors are keyed by field name.
// Takes plain values (multi-choice fields as arrays), so the browser can check one part with the same rules.
export const STEP_SCHEMAS = {
    personal: () => personalDetailsSchema(),
    education: () => alumniDetailsSchema(),
    work: () => workDetailsSchema,
} as const;
export type SignUpStep = keyof typeof STEP_SCHEMAS;

export const checkSignUpStep = (step: SignUpStep, values: Record<string, unknown>) => {
    const parsed = STEP_SCHEMAS[step]().safeParse(values);
    return parsed.success
        ? { ok: true as const, data: parsed.data }
        : { ok: false as const, errors: z.flattenError(parsed.error as z.ZodError).fieldErrors as Record<string, string[] | undefined> };
}

export const parseGraduateSignUp = (values: Record<string, unknown>) => {
    const personal = checkSignUpStep("personal", values);
    const education = checkSignUpStep("education", values);
    const work = checkSignUpStep("work", values);
    if (personal.ok && education.ok && work.ok) {
        return { ok: true as const, data: { personal: personal.data, education: education.data, work: work.data } as GraduateSignUp };
    }
    return {
        ok: false as const,
        errors: { ...(personal.ok ? {} : personal.errors), ...(education.ok ? {} : education.errors), ...(work.ok ? {} : work.errors) },
    };
}

// a sent form as plain values, with the multi-choice fields as arrays
export const signUpValues = (formData: FormData): Record<string, unknown> => ({
    ...Object.fromEntries(formData),
    careerAreas: formData.getAll("careerAreas"),
    regions: formData.getAll("regions"),
});

export const employerDetailsSchema = z.object({
    orgName: z.string().trim().min(2, "Enter your organization's name.").max(120, "Use at most 120 characters."),
    industry: z.string().trim().min(2, "Enter your industry.").max(80, "Use at most 80 characters."),
    website: z.string().trim().max(200, "Use at most 200 characters.")
        .refine((value) => value === "" || /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(value), "Enter a full address starting with http:// or https://."),
    region: z.enum(REGIONS, { error: "Choose a location." }),
    about: z.string().trim().max(1000, "Use at most 1,000 characters."),
    contactTitle: z.string().trim().min(2, "Enter your position.").max(80, "Use at most 80 characters."),
});

export const rejectSchema = z.object({
    userId: z.coerce.number().int().positive(),
    reason: z.string().trim().min(5, "Tell the person what to correct (at least 5 characters).").max(300, "Use at most 300 characters."),
});
