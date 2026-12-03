import { all, run, tx } from "@/lib/db";
import { STARTER_CREDENTIALS, STARTER_RESOURCES, STARTER_SKILLS } from "./catalogue-data";

// two credential names that differ only in case, spacing or punctuation are the same credential
export const normalizeCredential = (name: string) =>
    name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// idempotent: safe to run on every seed (batched via unnest for fast remote PostgreSQL roundtrips)
export const seedCatalogue = async (_unused?: unknown) => {
    await tx(async () => {
        await run(
            `INSERT INTO skills (name, category)
             SELECT name, category FROM unnest($1::text[], $2::text[]) AS t(name, category)
             ON CONFLICT (name) DO NOTHING`,
            [STARTER_SKILLS.map(([name]) => name), STARTER_SKILLS.map(([, category]) => category)],
        );
        await run(
            `INSERT INTO credentials (name, normalized_name)
             SELECT name, normalized_name FROM unnest($1::text[], $2::text[]) AS t(name, normalized_name)
             ON CONFLICT (normalized_name) DO NOTHING`,
            [STARTER_CREDENTIALS, STARTER_CREDENTIALS.map((name) => normalizeCredential(name))],
        );
        const skillRows = await all<{ id: number, name: string }>("SELECT id, name FROM skills");
        const credRows = await all<{ id: number, normalized_name: string }>("SELECT id, normalized_name FROM credentials");
        const skillByName = new Map(skillRows.map((r) => [r.name.toLowerCase(), r.id]));
        const credByNorm = new Map(credRows.map((r) => [r.normalized_name, r.id]));

        await run(
            `INSERT INTO resources (kind, skill_id, credential_id, title, format, cost, hours, reviewed)
             SELECT kind, skill_id, credential_id, title, format, cost, hours, 1
             FROM unnest($1::text[], $2::int[], $3::int[], $4::text[], $5::text[], $6::text[], $7::int[])
                 AS t(kind, skill_id, credential_id, title, format, cost, hours)
             ON CONFLICT DO NOTHING`,
            [
                STARTER_RESOURCES.map((r) => r.kind),
                STARTER_RESOURCES.map((r) => (r.kind === "skill" ? (skillByName.get(r.target.toLowerCase()) ?? null) : null)),
                STARTER_RESOURCES.map((r) => (r.kind === "credential" ? (credByNorm.get(normalizeCredential(r.target)) ?? null) : null)),
                STARTER_RESOURCES.map((r) => r.title),
                STARTER_RESOURCES.map((r) => r.format),
                STARTER_RESOURCES.map((r) => r.cost),
                STARTER_RESOURCES.map((r) => r.hours),
            ],
        );
    });
}
