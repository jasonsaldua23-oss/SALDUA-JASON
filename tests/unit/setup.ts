import { afterAll } from "vitest";
import { closeDb, dropSchema } from "@/lib/db";

// Every test file runs inside its own temporary PostgreSQL schema and drops it on exit,
// so unit tests never interfere with each other or touch the public schema.
const testSchema = `test_u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
process.env.PG_SCHEMA = testSchema;

afterAll(async () => {
    const hasPool = Boolean((globalThis as { pgState?: unknown }).pgState);
    if (!hasPool) return;
    try {
        await dropSchema(testSchema);
    } finally {
        await closeDb();
    }
});
