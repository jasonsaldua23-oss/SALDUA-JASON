// Backups and restores for Supabase PostgreSQL + uploaded files.
// A backup is a folder data/backups/<date-time>/ holding a consistent JSON snapshot of every table in the active
// PostgreSQL schema, a copy of the uploaded files, and a manifest describing both.
// The encryption key (DATA_ENCRYPTION_KEY or data/encryption.key) is deliberately NOT copied.
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { all, migrate, pluck, run, tx } from "@/lib/db";

export type Manifest = {
    createdAt: string,
    database: string,
    migrations: string[],
    rows: Record<string, number>,
    uploads: number,
};

// Tables in foreign-key dependency order so restore inserts parents before children
const RESTORE_ORDER = [
    "settings", "skills", "link_previews", "login_attempts", "email_outbox", "audit_log",
    "users", "files", "credentials", "profiles", "employer_profiles",
    "sessions", "email_tokens", "sign_in_challenges", "trusted_devices", "employer_invites",
    "career_interests", "preferred_regions", "user_skills", "experience", "education", "projects",
    "certifications", "certification_evidence",
    "posts", "comments", "reactions", "reports",
    "connections", "conversations", "conversation_members", "messages", "notifications",
    "jobs", "job_skills", "job_credentials", "saved_jobs", "applications", "job_invites", "job_searches",
    "resources", "plans", "plan_items",
    "mentor_settings", "mentor_topics", "mentorships", "mentorship_sessions",
    "tracer_responses", "announcements", "events", "event_rsvps",
    "understanding_checks", "evaluation_feedback", "eval_cases", "eval_ratings",
];

const stamp = (date = new Date()) => date.toISOString().replace(/[:.]/g, "-").replace("T", "_").slice(0, 19);

const copyTree = (from: string, to: string): number => {
    if (!fs.existsSync(from)) return 0;
    let copied = 0;
    fs.mkdirSync(to, { recursive: true });
    for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
        const source = path.join(from, entry.name), target = path.join(to, entry.name);
        if (entry.isDirectory()) copied += copyTree(source, target);
        else if (entry.isFile()) { fs.copyFileSync(source, target); copied++; }
    }
    return copied;
}

const listTables = () =>
    pluck<string>("SELECT tablename FROM pg_tables WHERE schemaname = current_schema() ORDER BY tablename");

const snapshotTables = async () => {
    const tables = await listTables();
    const data: Record<string, Record<string, unknown>[]> = {};
    const rows: Record<string, number> = {};
    for (const table of tables) {
        const records = await all(`SELECT * FROM "${table}"`);
        data[table] = records;
        rows[table] = records.length;
    }
    return { tables, data, rows };
}

export const backup = async ({ uploadsDir, backupsDir }: { dbPath?: string, uploadsDir: string, backupsDir: string }) => {
    // Fix: simultaneous backups must never overwrite one another's snapshots.
    const folder = path.join(backupsDir, `${stamp()}-${randomUUID()}`);
    fs.mkdirSync(folder, { recursive: true });
    const { data, rows, migrations } = await tx(async () => {
        // Fix: all tables must reflect the same snapshot even while members are writing data.
        await run("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
        const snap = await snapshotTables();
        const migs = await pluck<string>("SELECT version FROM schema_migrations ORDER BY version");
        return { ...snap, migrations: migs };
    });

    fs.writeFileSync(path.join(folder, "snapshot.json"), JSON.stringify(data));
    const manifest: Manifest = {
        createdAt: new Date().toISOString(),
        database: "snapshot.json",
        migrations,
        rows,
        uploads: copyTree(uploadsDir, path.join(folder, "uploads")),
    };
    fs.writeFileSync(path.join(folder, "manifest.json"), JSON.stringify(manifest, null, 2));
    return { folder, manifest };
}

const moveIfExists = (from: string, to: string) => {
    if (!fs.existsSync(from)) return;
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.renameSync(from, to);
}

const tableColumns = async (table: string) => new Set(await pluck<string>(
    "SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1",
    [table],
));

const insertRows = async (table: string, rows: Record<string, unknown>[], deferSelfFk?: { col: string, pk: string }) => {
    if (rows.length === 0) return;
    const validCols = await tableColumns(table);
    const cols = Object.keys(rows[0]).filter((c) => validCols.has(c));
    if (cols.length === 0) return;
    const colList = cols.map((c) => `"${c}"`).join(", ");
    const placeholders = cols.map((_, i) => `$${i + 1}`).join(", ");
    const sql = `INSERT INTO "${table}" (${colList}) VALUES (${placeholders})`;
    const deferred: { pk: unknown, val: unknown }[] = [];

    for (const row of rows) {
        const values = cols.map((c) => {
            if (deferSelfFk && c === deferSelfFk.col && row[c] !== null && row[c] !== undefined) {
                deferred.push({ pk: row[deferSelfFk.pk], val: row[c] });
                return null;
            }
            return row[c];
        });
        await run(sql, values);
    }
    if (deferSelfFk) {
        for (const item of deferred) {
            await run(`UPDATE "${table}" SET "${deferSelfFk.col}" = $1 WHERE "${deferSelfFk.pk}" = $2`, [item.val, item.pk]);
        }
    }
}

export const restore = async ({ folder, uploadsDir, backupsDir }: { folder: string, dbPath?: string, uploadsDir: string, backupsDir: string }) => {
    const manifest = JSON.parse(fs.readFileSync(path.join(folder, "manifest.json"), "utf8")) as Manifest;
    let snapshot: Record<string, Record<string, unknown>[]>;
    try {
        snapshot = JSON.parse(fs.readFileSync(path.join(folder, manifest.database), "utf8"));
        if (!snapshot || typeof snapshot !== "object" || !Array.isArray(snapshot.users)) {
            throw new Error("missing users table");
        }
    } catch (error) {
        throw new Error(`This backup's database is damaged: ${error instanceof Error ? error.message : String(error)}`);
    }

    // Fix: the recovery copy needs a manifest too, so the normal restore command can read it.
    const { folder: aside } = await backup({ uploadsDir, backupsDir });

    const applied = await migrate();
    await tx(async () => {
        const existingTables = (await listTables()).filter((t) => t !== "schema_migrations");
        if (existingTables.length > 0) {
            await run(`TRUNCATE TABLE ${existingTables.map((t) => `"${t}"`).join(", ")} RESTART IDENTITY CASCADE`);
        }

        const existingSet = new Set(existingTables);
        const ordered = [
            ...RESTORE_ORDER.filter((t) => existingSet.has(t) && t in snapshot),
            ...Object.keys(snapshot).filter((t) => existingSet.has(t) && !RESTORE_ORDER.includes(t)),
        ];
        for (const table of ordered) {
            const selfFk = table === "users" ? { col: "verified_by", pk: "id" }
                : table === "posts" ? { col: "repost_of", pk: "id" }
                    : undefined;
            await insertRows(table, snapshot[table] ?? [], selfFk);
        }

        // Advance every SERIAL sequence past the restored maximum ID in one pass
        await run(`
            DO $$
            DECLARE rec RECORD;
            DECLARE max_id BIGINT;
            BEGIN
                FOR rec IN
                    SELECT c.relname AS tbl, a.attname AS col, pg_get_serial_sequence(format('%I.%I', n.nspname, c.relname), a.attname) AS seq
                    FROM pg_class c
                    JOIN pg_namespace n ON n.oid = c.relnamespace
                    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
                    WHERE n.nspname = current_schema() AND c.relkind = 'r'
                      AND pg_get_serial_sequence(format('%I.%I', n.nspname, c.relname), a.attname) IS NOT NULL
                LOOP
                    EXECUTE format('SELECT MAX(%I) FROM %I.%I', rec.col, current_schema(), rec.tbl) INTO max_id;
                    IF max_id IS NULL THEN
                        PERFORM setval(rec.seq, 1, false);
                    ELSE
                        PERFORM setval(rec.seq, max_id, true);
                    END IF;
                END LOOP;
            END $$;
        `);
    });

    // Fix: leave live uploads in place until database validation and restoration have succeeded.
    moveIfExists(uploadsDir, path.join(aside, "live-uploads"));
    copyTree(path.join(folder, "uploads"), uploadsDir);
    const rows = (await snapshotTables()).rows;
    return { aside, applied, rows, manifest };
}
