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
