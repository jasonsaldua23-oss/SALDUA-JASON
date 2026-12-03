import { z } from "zod";
import { COMMENT_MAX_LENGTH, POST_MAX_LENGTH, REPORT_REASONS } from "@/lib/constants";

const url = z.string().trim().max(500, "Use a shorter link.")
    .refine((value) => value === "" || /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(value), "Enter a full link starting with http:// or https://.")
    .default("");

export const postSchema = z.object({
    body: z.string().trim().max(POST_MAX_LENGTH, `Use at most ${POST_MAX_LENGTH.toLocaleString("en")} characters.`).default(""),
    linkUrl: url,
    repostOf: z.union([z.literal("").transform(() => null), z.coerce.number().int().positive()]).default(null),
});

export const commentSchema = z.object({
    body: z.string().trim().min(1, "Write a comment first.").max(COMMENT_MAX_LENGTH, `Use at most ${COMMENT_MAX_LENGTH.toLocaleString("en")} characters.`),
});

export const reportSchema = z.object({
    reason: z.enum(REPORT_REASONS, { error: "Choose a reason." }),
    details: z.string().trim().max(500, "Use at most 500 characters.").default(""),
});
