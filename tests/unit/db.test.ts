import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { MIGRATIONS_DIR, dropSchema, migrate, query } from "@/lib/db";

const tempDirs: string[] = [];
const tempSchemas: string[] = [];

const tempDir = () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "skillbridge-test-"));
    tempDirs.push(dir);
    return dir;
};

const tempSchema = () => {
    const name = `test_mig_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    tempSchemas.push(name);
    return name;
};

afterEach(async () => {
    for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
    for (const schema of tempSchemas.splice(0)) await dropSchema(schema).catch(() => {});
});

describe("migrations", () => {
    it("applies every migration once and records it", async () => {
        const schema = tempSchema();
        const first = await migrate(MIGRATIONS_DIR, schema);
        expect(first).toContain("001_schema.sql");
        expect(await migrate(MIGRATIONS_DIR, schema)).toEqual([]);

        const res = await query<{ value: string }>(`SELECT value FROM "${schema}".settings WHERE key = 'match_weights'`);
        expect(JSON.parse(res.rows[0].value)).toEqual({ skills: 50, cred: 20, exp: 20, pref: 10 });
    });

    it("enforces foreign keys and cascades on delete", async () => {
        const schema = tempSchema();
        await migrate(MIGRATIONS_DIR, schema);
        const inserted = await query<{ id: number }>(
            `INSERT INTO "${schema}".users (email, password_hash, role, first_name, last_name, slug)
             VALUES ('pia@test.example', 'x', 'alumni', 'Pia', 'Aquino', 'pia') RETURNING id`,
        );
        const pia = inserted.rows[0].id;
        await query(`INSERT INTO "${schema}".sessions (id, user_id, expires_at) VALUES ('s1', $1, '2099-01-01')`, [pia]);
        await query(`INSERT INTO "${schema}".profiles (user_id, program, grad_year) VALUES ($1, 'BS Nursing', 2023)`, [pia]);
        await query(`INSERT INTO "${schema}".posts (author_id, body) VALUES ($1, 'Hello')`, [pia]);

        await expect(
            query(`INSERT INTO "${schema}".posts (author_id, body) VALUES (999999, 'Orphan')`),
        ).rejects.toMatchObject({ code: "23503" });

        await query(`DELETE FROM "${schema}".users WHERE id = $1`, [pia]);
        for (const table of ["sessions", "profiles", "posts"]) {
            const count = await query<{ c: number }>(`SELECT COUNT(*) AS c FROM "${schema}"."${table}"`);
            expect(count.rows[0].c).toBe(0);
        }
    });

    it("rolls back a failing migration and does not record it", async () => {
        const dir = tempDir();
        const schema = tempSchema();
        fs.writeFileSync(path.join(dir, "001_ok.sql"), "CREATE TABLE a (id SERIAL PRIMARY KEY);");
        fs.writeFileSync(path.join(dir, "002_broken.sql"), "CREATE TABLE b (id SERIAL PRIMARY KEY); THIS IS NOT SQL;");

        await expect(migrate(dir, schema)).rejects.toThrow();
        const recorded = await query<{ version: string }>(`SELECT version FROM "${schema}".schema_migrations`);
        expect(recorded.rows.map((r) => r.version)).toEqual(["001_ok.sql"]);
        const tableB = await query<{ tablename: string }>(
            "SELECT tablename FROM pg_tables WHERE schemaname = $1 AND tablename = 'b'",
            [schema],
        );
        expect(tableB.rows).toHaveLength(0);
    });

    it("handles concurrent migrations safely via advisory lock", async () => {
        const schema = tempSchema();
        const [a, b] = await Promise.all([migrate(MIGRATIONS_DIR, schema), migrate(MIGRATIONS_DIR, schema)]);
        expect([...a, ...b].sort()).toEqual(["001_schema.sql", "002_server_only_access.sql", "003_indexes.sql", "004_two_factor_settings.sql", "005_job_search_history.sql"]);
        const count = await query<{ c: number }>(`SELECT COUNT(*) AS c FROM "${schema}".settings`);
        expect(count.rows[0].c).toBe(2);
    });

    it("refuses student accounts: Skillbridge is for graduates and staff", async () => {
        const schema = tempSchema();
        await migrate(MIGRATIONS_DIR, schema);
        const insert = (role: string) => query(
            `INSERT INTO "${schema}".users (email, password_hash, role, first_name, last_name, slug)
             VALUES ($1, 'x', $2, 'A', 'B', $3)`,
            [`${role}@test.example`, role, role],
        );
        await expect(insert("student")).rejects.toMatchObject({ code: "23514" });
        for (const role of ["alumni", "employer", "admin", "faculty", "reviewer"]) await insert(role);
        await expect(
            query(`UPDATE "${schema}".users SET role = 'student' WHERE email = 'alumni@test.example'`),
        ).rejects.toMatchObject({ code: "23514" });
    });

    it("keeps audit log rows immutable", async () => {
        const schema = tempSchema();
        await migrate(MIGRATIONS_DIR, schema);
        await query(`INSERT INTO "${schema}".audit_log (action) VALUES ('sign_in')`);
        await expect(query(`UPDATE "${schema}".audit_log SET action = 'tampered'`)).rejects.toThrow(/cannot be changed/);
        await expect(query(`DELETE FROM "${schema}".audit_log`)).rejects.toThrow(/cannot be deleted/);
    });

    // Regression: hosted Supabase defaults must not expose server-managed data through browser roles.
    it("enables RLS and removes browser-role table privileges", async () => {
        const schema = tempSchema();
        await migrate(MIGRATIONS_DIR, schema);
        const unprotected = await query<{ n: number }>(
            "SELECT COUNT(*) AS n FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = $1 AND c.relkind = 'r' AND NOT c.relrowsecurity", [schema],
        );
        expect(unprotected.rows[0].n).toBe(0);
        const grants = await query<{ n: number }>(
            "SELECT COUNT(*) AS n FROM information_schema.table_privileges WHERE table_schema = $1 AND grantee IN ('anon', 'authenticated')", [schema],
        );
        expect(grants.rows[0].n).toBe(0);
        // The server connection still performs its normal queries.
        expect((await query(`SELECT * FROM "${schema}".settings`)).rows).toHaveLength(2);
    });
});
