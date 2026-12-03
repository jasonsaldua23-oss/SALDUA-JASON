// Encryption of sensitive personal details in the database (AES-256-GCM).
//
// Encrypted columns: profiles.birth_date, profiles.mobile and profiles.id_number. They are only read through
// models/profile.model.ts, which encrypts on save and decrypts on read, so the rest of the app sees plain values.
// A stored value looks like "enc:v1:<iv>:<auth tag>:<ciphertext>" (base64 parts). GCM's auth tag means a changed
// value fails to decrypt instead of giving wrong text.
//
// The key is never stored in the database. It comes from, in order:
//  1. DATA_ENCRYPTION_KEY: 32 bytes as 64 hex characters or base64 (set this on a server)
//  2. a key file next to the database (data/encryption.key), made on first use, for local copies
//  3. a throwaway key for an in-memory test database
// Losing the key means losing these details, so back the key up separately from the database.
import { createCipheriv, createDecipheriv, randomBytes } from "crypto";
import fs from "fs";
import path from "path";
import type { PoolClient } from "pg";

const PREFIX = "enc:v1:";
const ALGORITHM = "aes-256-gcm";

const parseKey = (text: string) => {
    const trimmed = text.trim();
    const key = /^[0-9a-f]{64}$/i.test(trimmed) ? Buffer.from(trimmed, "hex") : Buffer.from(trimmed, "base64");
    if (key.length !== 32) throw new Error("The data encryption key must be 32 bytes, written as 64 hex characters or in base64.");
    return key;
}

export const keyFilePath = () => process.env.DATA_ENCRYPTION_KEY_FILE
    || path.join(path.dirname(process.env.DATABASE_PATH || path.join(process.cwd(), "data", "skillbridge.db")), "encryption.key");

const loadKey = () => {
    if (process.env.DATA_ENCRYPTION_KEY) return parseKey(process.env.DATA_ENCRYPTION_KEY);
    if (process.env.DATABASE_PATH === ":memory:") return randomBytes(32);

    const file = keyFilePath();
    if (!fs.existsSync(file)) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        try {
            // "wx": never overwrite a key that another program (the app, a script) has just made
            fs.writeFileSync(file, `${randomBytes(32).toString("base64")}\n`, { flag: "wx", mode: 0o600 });
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
        }
    }
    return parseKey(fs.readFileSync(file, "utf8"));
}

let cachedKey: Buffer | undefined;
const key = () => (cachedKey ??= loadKey());

// tests switch keys by changing DATA_ENCRYPTION_KEY, then calling this
export const resetEncryptionKey = () => { cachedKey = undefined; };

export const isEncrypted = (value: string | null | undefined) => typeof value === "string" && value.startsWith(PREFIX);

// empty values stay empty (they hold nothing to protect); values already encrypted are left as they are
export const encryptField = <T extends string | null | undefined>(value: T): T => {
    if (value === null || value === undefined || value === "" || isEncrypted(value)) return value;
    const iv = randomBytes(12);
    const cipher = createCipheriv(ALGORITHM, key(), iv);
    const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
    return `${PREFIX}${iv.toString("base64")}:${cipher.getAuthTag().toString("base64")}:${encrypted.toString("base64")}` as T;
}

// values saved before encryption was switched on are returned as they are (they are encrypted at the next start)
export const decryptField = <T extends string | null | undefined>(value: T): T => {
    if (!isEncrypted(value)) return value;
    const [iv, tag, data] = (value as string).slice(PREFIX.length).split(":");
    try {
        const decipher = createDecipheriv(ALGORITHM, key(), Buffer.from(iv, "base64"));
        decipher.setAuthTag(Buffer.from(tag, "base64"));
        return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8") as T;
    } catch {
        throw new Error("Could not decrypt personal details: the data encryption key is not the one they were saved with.");
    }
}

// Encrypts the details saved before encryption was added. Runs each time the app opens the database;
// once everything is encrypted it finds nothing to do.
export const encryptExistingPersonalData = async (client: PoolClient) => {
    const plain = (column: string) => `(${column} IS NOT NULL AND ${column} != '' AND ${column} NOT LIKE '${PREFIX}%')`;
    const check = await client.query(`SELECT 1 FROM profiles WHERE ${plain("birth_date")} OR ${plain("mobile")} OR ${plain("id_number")} LIMIT 1`);
    if (check.rowCount === 0) return 0;
    await client.query("BEGIN");
    try {
        const { rows } = await client.query<{ user_id: number, birth_date: string | null, mobile: string | null, id_number: string | null }>(
            `SELECT user_id, birth_date, mobile, id_number FROM profiles WHERE ${plain("birth_date")} OR ${plain("mobile")} OR ${plain("id_number")} FOR UPDATE`,
        );
        for (const row of rows) {
            await client.query(
                "UPDATE profiles SET birth_date = $1, mobile = $2, id_number = $3 WHERE user_id = $4",
                [encryptField(row.birth_date), encryptField(row.mobile), encryptField(row.id_number), row.user_id],
            );
        }
        await client.query("COMMIT");
        return rows.length;
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    }
}
