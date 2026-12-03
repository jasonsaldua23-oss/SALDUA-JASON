import { z } from "zod";
import { isCalendarDate, manilaToday } from "@/lib/personal";
import { manilaInputToIso } from "@/lib/time";

const text = (max: number) => z.string().trim().max(max, `Use at most ${max.toLocaleString("en")} characters.`);
const link = z.string().trim().max(500, "Use a shorter link.")
    .refine((value) => value === "" || /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(value), "Enter a full link starting with http:// or https://.")
    .default("");
const audience = z.enum(["all", "alumni", "employer"], { error: "Choose who should see it." });

export const announcementSchema = z.object({
    title: text(120).min(3, "Enter a title."),
    body: text(2000).min(10, "Write the announcement (at least 10 characters)."),
    audience,
    linkUrl: link,
    showUntil: z.string().trim().default("")
        .refine((value) => value === "" || isCalendarDate(value), "Choose a valid date.")
        .refine((value) => value === "" || value >= manilaToday(), "Choose today or a later date.")
        .transform((value) => value || null),
});

// datetime-local values are read as Philippine time
const when = (message: string) => z.string().trim().default("").transform((value, ctx) => {
    if (value === "") return null;
    const iso = manilaInputToIso(value);
    if (!iso) { ctx.addIssue({ code: "custom", message }); return z.NEVER; }
    return iso;
});

export const eventSchema = z.object({
    title: text(120).min(3, "Enter the event's name."),
    description: text(3000).min(10, "Describe the event (at least 10 characters)."),
    startsAt: when("Choose when it starts."),
    endsAt: when("Choose when it ends, or leave it blank."),
    location: text(200).min(2, "Say where it happens, or write Online."),
    linkUrl: link,
    audience,
    // number of places; blank for no limit
    capacity: z.union([
        z.literal("").transform(() => null),
        z.coerce.number({ error: "Enter a number of places, or leave it blank." }).int("Use a whole number.").min(1, "At least 1 place.").max(100_000, "At most 100,000 places."),
    ]).default(null),
}).superRefine((event, ctx) => {
    if (!event.startsAt) ctx.addIssue({ code: "custom", message: "Choose when it starts.", path: ["startsAt"] });
    else if (event.endsAt && event.endsAt < event.startsAt) ctx.addIssue({ code: "custom", message: "It cannot end before it starts.", path: ["endsAt"] });
}).transform((event) => ({ ...event, startsAt: event.startsAt as string }));
