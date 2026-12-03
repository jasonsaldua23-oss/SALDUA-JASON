import { closeDb, dropSchema } from "@/lib/db";

export default async function globalTeardown() {
    const schema = process.env.PG_SCHEMA;
    try {
        if (schema && schema !== "public") await dropSchema(schema);
    } finally {
        await closeDb();
    }
}
