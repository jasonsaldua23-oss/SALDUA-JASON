import { AsyncLocalStorage } from "node:async_hooks";
import fs from "node:fs";
import path from "node:path";
import { Pool, types, type PoolClient, type QueryResult, type QueryResultRow } from "pg";
import { encryptExistingPersonalData } from "./encryption";

// Return PostgreSQL INT8 (COUNT(*), SUM, BIGINT) and NUMERIC as JavaScript numbers
types.setTypeParser(20, (value) => Number(value));
types.setTypeParser(1700, (value) => Number(value));

export const DATA_DIR = path.join(process.cwd(), "data");
export const DEFAULT_DB_PATH = path.join(DATA_DIR, "skillbridge.db");
export const MIGRATIONS_DIR = path.join(process.cwd(), "db", "pg-migrations");
const MIGRATION_FILE = /^\d{3}_[a-z0-9_]+\.sql$/;
const VALID_SCHEMA = /^[a-z_][a-z0-9_]*$/i;

// Load .env.local automatically for CLI scripts / tests when Next.js hasn't loaded it
const loadLocalEnv = () => {
    if (process.env.DATABASE_URL) return;
    const envPath = path.join(process.cwd(), ".env.local");
    if (!fs.existsSync(envPath)) return;
    for (const raw of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
        const line = raw.trim();
        if (!line || line.startsWith("#")) continue;
        const idx = line.indexOf("=");
        if (idx <= 0) continue;
        const key = line.slice(0, idx).trim();
        let val = line.slice(idx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
        if (process.env[key] === undefined) process.env[key] = val;
    }
};

export const currentSchema = () => {
    loadLocalEnv();
    const schema = process.env.PG_SCHEMA?.trim() || "public";
    if (!VALID_SCHEMA.test(schema)) throw new Error(`Invalid PG_SCHEMA name: ${schema}`);
    return schema;
};

export const databaseUrl = () => {
    loadLocalEnv();
    const url = process.env.DATABASE_URL?.trim();
    if (!url) throw new Error("DATABASE_URL is not set. Add your Supabase PostgreSQL connection string to .env.local.");
    return url;
};

const sslOption = (url: string) => {
    if (process.env.PG_SSL === "false" || /localhost|127\.0\.0\.1/.test(url)) return false;
    return { rejectUnauthorized: false };
};

type TaggedClient = PoolClient & { __sbSchema?: string };
type DbState = { pool: Pool, key: string, ready?: Promise<void> };

const globalForDb = globalThis as unknown as {
    pgState?: DbState,
    pgTxStorage?: AsyncLocalStorage<PoolClient>,
};

const txStorage = (globalForDb.pgTxStorage ??= new AsyncLocalStorage<PoolClient>());

const getState = (): DbState => {
    const url = databaseUrl();
    const schema = currentSchema();
    const key = `${url}::${schema}`;
    if (globalForDb.pgState && globalForDb.pgState.key === key) return globalForDb.pgState;
    if (globalForDb.pgState) void globalForDb.pgState.pool.end().catch(() => {});
    const max = Math.max(1, Number(process.env.PG_POOL_MAX) || 5);
    const pool = new Pool({
        connectionString: url,
        ssl: sslOption(url),
        max,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 15_000,
    });
    globalForDb.pgState = { pool, key };
    return globalForDb.pgState;
};

const prepareClient = async (client: TaggedClient, schema: string) => {
    if (client.__sbSchema === schema) return;
    await client.query(`SET search_path TO "${schema}", extensions`);
    client.__sbSchema = schema;
};

export const migrate = async (dir = MIGRATIONS_DIR, schema = currentSchema()): Promise<string[]> => {
    if (!VALID_SCHEMA.test(schema)) throw new Error(`Invalid schema name: ${schema}`);
    const { pool } = getState();
    const client = (await pool.connect()) as TaggedClient;
    try {
        // Ensure citext is available in extensions (Supabase keeps extensions in the extensions schema)
        await client.query("CREATE SCHEMA IF NOT EXISTS extensions");
        await client.query("CREATE EXTENSION IF NOT EXISTS citext WITH SCHEMA extensions");
        if (schema !== "public") await client.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
        await client.query(`SET search_path TO "${schema}", extensions`);
        client.__sbSchema = schema;

        // Serialize concurrent migrations on the same schema
        await client.query("SELECT pg_advisory_lock(hashtext($1))", [`skillbridge_migrate:${schema}`]);
        try {
            await client.query(`
                CREATE TABLE IF NOT EXISTS schema_migrations (
                    version    TEXT PRIMARY KEY,
                    applied_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
                )
            `);
            const existing = await client.query<{ version: string }>("SELECT version FROM schema_migrations");
            const applied = new Set(existing.rows.map((r) => r.version));
            const pending = fs.readdirSync(dir).filter((file) => MIGRATION_FILE.test(file) && !applied.has(file)).sort();
            const newlyApplied: string[] = [];

            for (const file of pending) {
                const sql = fs.readFileSync(path.join(dir, file), "utf8");
                await client.query("BEGIN");
                try {
                    const already = await client.query("SELECT 1 FROM schema_migrations WHERE version = $1", [file]);
                    if (already.rowCount === 0) {
                        await client.query(sql);
                        await client.query("INSERT INTO schema_migrations (version) VALUES ($1)", [file]);
                        newlyApplied.push(file);
                    }
                    await client.query("COMMIT");
                } catch (error) {
                    await client.query("ROLLBACK");
                    throw error;
                }
            }
            return newlyApplied;
        } finally {
            await client.query("SELECT pg_advisory_unlock(hashtext($1))", [`skillbridge_migrate:${schema}`]);
        }
    } finally {
        client.release();
    }
};

export const ensureReady = async () => {
    const state = getState();
    if (!state.ready) {
        const schema = currentSchema();
        state.ready = (async () => {
            await migrate(MIGRATIONS_DIR, schema);
            const client = (await state.pool.connect()) as TaggedClient;
            try {
                await prepareClient(client, schema);
                await encryptExistingPersonalData(client);
            } finally {
                client.release();
            }
        })().catch((error) => {
            state.ready = undefined;
            throw error;
        });
    }
    await state.ready;
};

export const withClient = async <T>(fn: (client: PoolClient) => Promise<T>): Promise<T> => {
    const active = txStorage.getStore();
    if (active) return fn(active);
    await ensureReady();
    const schema = currentSchema();
    const client = (await getState().pool.connect()) as TaggedClient;
    try {
        await prepareClient(client, schema);
        return await fn(client);
    } finally {
        client.release();
    }
};

export const query = async <T extends QueryResultRow = QueryResultRow>(sql: string, params?: unknown[]): Promise<QueryResult<T>> =>
    withClient((client) => client.query<T>(sql, params));

export const all = async <T extends QueryResultRow = QueryResultRow>(sql: string, params?: unknown[]): Promise<T[]> =>
    (await query<T>(sql, params)).rows;

export const one = async <T extends QueryResultRow = QueryResultRow>(sql: string, params?: unknown[]): Promise<T | undefined> =>
    (await query<T>(sql, params)).rows[0];

export const pluck = async <T = unknown>(sql: string, params?: unknown[]): Promise<T[]> => {
    const res = await query(sql, params);
    const col = res.fields[0]?.name;
    if (!col) return [];
    return res.rows.map((row) => row[col] as T);
};

export const scalar = async <T = unknown>(sql: string, params?: unknown[]): Promise<T | undefined> => {
    const res = await query(sql, params);
    const col = res.fields[0]?.name;
    if (!col || res.rows.length === 0) return undefined;
    return res.rows[0][col] as T;
};

export const run = async (sql: string, params?: unknown[]): Promise<{ changes: number }> => {
    const res = await query(sql, params);
    return { changes: res.rowCount ?? 0 };
};

export const exec = async (sql: string): Promise<void> => {
    await query(sql);
};

export const tx = async <T>(fn: () => Promise<T>): Promise<T> => {
    // Nested tx() reuses the enclosing transaction client
    if (txStorage.getStore()) return fn();
    await ensureReady();
    const schema = currentSchema();
    const client = (await getState().pool.connect()) as TaggedClient;
    try {
        await prepareClient(client, schema);
        await client.query("BEGIN");
        try {
            const result = await txStorage.run(client, fn);
            await client.query("COMMIT");
            return result;
        } catch (error) {
            await client.query("ROLLBACK");
            throw error;
        }
    } finally {
        client.release();
    }
};

export const isUniqueViolation = (error: unknown, constraint?: string) => {
    const pgErr = error as { code?: string, constraint?: string } | null;
    if (!pgErr || pgErr.code !== "23505") return false;
    return constraint ? pgErr.constraint === constraint : true;
};

export const dropSchema = async (schema: string) => {
    if (!VALID_SCHEMA.test(schema) || schema === "public" || schema === "extensions") {
        throw new Error(`Refusing to drop schema: ${schema}`);
    }
    const { pool } = getState();
    await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    if (globalForDb.pgState?.key.endsWith(`::${schema}`)) globalForDb.pgState.ready = undefined;
};

export const resetPublicSchema = async () => {
    const schema = currentSchema();
    const { pool } = getState();
    const client = (await pool.connect()) as TaggedClient;
    try {
        await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
        await client.query(`CREATE SCHEMA "${schema}"`);
        client.__sbSchema = undefined;
    } finally {
        client.release();
    }
    if (globalForDb.pgState) globalForDb.pgState.ready = undefined;
    return migrate(MIGRATIONS_DIR, schema);
};

export const closeDb = async () => {
    if (!globalForDb.pgState) return;
    const { pool } = globalForDb.pgState;
    globalForDb.pgState = undefined;
    await pool.end();
};

const db = { query, all, one, pluck, scalar, run, exec, tx };
export type Db = typeof db;
export default db;
