import { z } from "zod";

// what a server action sends back to its form
export type FormState = {
    ok?: boolean,
    message?: string,                               // shown above the form
    errors?: Record<string, string[] | undefined>,  // shown under each field
    values?: Record<string, string>,                // refills the form after an error
};

export const fieldErrors = (error: z.ZodError) => z.flattenError(error).fieldErrors as Record<string, string[] | undefined>;

// the submitted text fields, minus passwords and Next.js' internal fields
export const formValues = (formData: FormData, omit: string[] = []) => {
    const values: Record<string, string> = {};
    formData.forEach((value, key) => {
        if (typeof value === "string" && !key.startsWith("$") && !omit.includes(key)) values[key] = value;
    });
    return values;
}

// only same-site paths are allowed after sign-in, so a crafted link cannot send people to another website
export const safeNextPath = (next: unknown, fallback = "/feed") =>
    typeof next === "string" && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : fallback;

const MAX_PG_INT = 2_147_483_647;

// strict 32-bit positive integer for PostgreSQL INTEGER route/query IDs (rejects floats, NaN, and int4 overflow)
export const parsePositiveInt = (raw?: string | null): number | null => {
    if (!raw || !/^\d+$/.test(raw)) return null;
    const n = Number(raw);
    return Number.isSafeInteger(n) && n >= 1 && n <= MAX_PG_INT ? n : null;
}

// safe pagination page number (always a finite integer in 1..100000)
export const parsePage = (raw?: string | null, max = 100_000): number => {
    const n = parsePositiveInt(raw);
    return n ? Math.min(max, n) : 1;
}
