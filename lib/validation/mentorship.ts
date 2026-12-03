import { z } from "zod";
import { MENTOR_TOPICS } from "@/lib/constants";
import { manilaInputToIso, nowIso } from "@/lib/time";

const text = (max: number) => z.string().trim().max(max, `Use at most ${max.toLocaleString("en")} characters.`);

export const mentorSettingsSchema = z.object({
    accepting: z.boolean(),
    maxMentees: z.coerce.number({ error: "Enter a number from 1 to 10." }).int("Use a whole number.").min(1, "Take at least 1 mentee.").max(10, "Take at most 10 mentees."),
    availability: text(200).min(3, "Say when you are usually free, e.g. Saturday mornings, online."),
    about: text(1000).default(""),
    topics: z.array(z.enum(MENTOR_TOPICS)).transform((a) => Array.from(new Set(a))).pipe(z.array(z.enum(MENTOR_TOPICS)).min(1, "Choose at least one topic you can help with.")),
});

export const mentorSettingsFromForm = (formData: FormData) => ({
    accepting: formData.get("accepting") === "on",
    maxMentees: formData.get("maxMentees") ?? undefined,
    availability: formData.get("availability") ?? undefined,
    about: formData.get("about") ?? undefined,
    topics: formData.getAll("topics").map(String),
});

export const mentorshipRequestSchema = z.object({
    topic: z.enum(MENTOR_TOPICS, { error: "Choose what you would like help with." }),
    message: text(1000).min(20, "Introduce yourself and say what you hope to learn (at least 20 characters)."),
});

export const mentorshipResponseSchema = z.object({
    message: text(500).default(""),
});

export const sessionSchema = z.object({
    // entered in Philippine time, stored as UTC
    scheduledAt: z.string({ error: "Choose a date and time." }).trim().transform((value, ctx) => {
        const iso = manilaInputToIso(value);
        if (!iso) ctx.addIssue({ code: "custom", message: "Choose a date and time." });
        else if (iso <= nowIso()) ctx.addIssue({ code: "custom", message: "Choose a time in the future." });
        else return iso;
        return z.NEVER;
    }),
    durationMinutes: z.coerce.number({ error: "Choose how long." }).int().min(15, "At least 15 minutes.").max(240, "At most 4 hours."),
    mode: z.enum(["online", "in_person"], { error: "Choose online or in person." }),
    location: text(300).default(""),
    agenda: text(1000).default(""),
}).superRefine((session, ctx) => {
    if (session.mode === "in_person" && !session.location) ctx.addIssue({ code: "custom", message: "Say where you will meet.", path: ["location"] });
    if (session.mode === "online" && session.location && !/^https?:\/\/\S+$/i.test(session.location)) {
        ctx.addIssue({ code: "custom", message: "Enter the meeting link starting with https://, or leave it blank to send it later in chat.", path: ["location"] });
    }
});
