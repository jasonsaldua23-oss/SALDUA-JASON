import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { backup, restore } from "@/lib/backup";
import { run, scalar } from "@/lib/db";

const dirs: string[] = [];
const tempDir = () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), "skillbridge-backup-")); dirs.push(dir); return dir; };
afterEach(() => { for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true }); });

describe("backup and restore", () => {
    it("copies the database and uploads, then puts them back after a loss, keeping the damaged state aside", async () => {
        const root = tempDir();
        const uploadsDir = path.join(root, "uploads"), backupsDir = path.join(root, "backups");
        await run(
            "INSERT INTO users (email, password_hash, role, first_name, last_name, slug) VALUES ('pia@test.example', 'x', 'alumni', 'Pia', 'Aquino', 'pia')",
        );
        fs.mkdirSync(path.join(uploadsDir, "evidence"), { recursive: true });
        fs.writeFileSync(path.join(uploadsDir, "photo.png"), "photo");
        fs.writeFileSync(path.join(uploadsDir, "evidence", "proof.pdf"), "%PDF-proof");

        // made while the database is open, as it would be while the app runs
        const { folder, manifest } = await backup({ uploadsDir, backupsDir });
        expect(manifest.rows.users).toBe(1);
        expect(manifest.uploads).toBe(2);
        expect(manifest.migrations).toContain("001_schema.sql");
        expect(fs.existsSync(path.join(folder, "manifest.json"))).toBe(true);

        // the loss
        await run("DELETE FROM users");
        fs.rmSync(path.join(uploadsDir, "photo.png"));

        const result = await restore({ folder, uploadsDir, backupsDir });
        expect(result.rows.users).toBe(1);
        expect(fs.readFileSync(path.join(uploadsDir, "photo.png"), "utf8")).toBe("photo");
        expect(fs.readFileSync(path.join(uploadsDir, "evidence", "proof.pdf"), "utf8")).toBe("%PDF-proof");
        // what was there before the restore was moved aside, not deleted
        expect(fs.existsSync(path.join(result.aside, "snapshot.json"))).toBe(true);
        expect(fs.existsSync(path.join(result.aside, "manifest.json"))).toBe(true);
        expect(await scalar<string>("SELECT first_name FROM users")).toBe("Pia");
    });

    it("refuses a damaged backup", async () => {
        const root = tempDir();
        const folder = path.join(root, "broken");
        fs.mkdirSync(folder);
        fs.writeFileSync(path.join(folder, "snapshot.json"), "this is not a database");
        fs.writeFileSync(path.join(folder, "manifest.json"), JSON.stringify({ database: "snapshot.json" }));
        await expect(
            restore({ folder, uploadsDir: path.join(root, "uploads"), backupsDir: path.join(root, "backups") }),
        ).rejects.toThrow(/damaged/);
    });

    // Regression: a database constraint error must not remove the live files.
    it("preserves uploads and database rows when restoring invalid rows fails", async () => {
        const root = tempDir();
        const uploadsDir = path.join(root, "uploads"), backupsDir = path.join(root, "backups");
        fs.mkdirSync(uploadsDir);
        fs.writeFileSync(path.join(uploadsDir, "keep.txt"), "live upload");
        const count = await scalar<number>("SELECT COUNT(*) FROM users");
        const { folder } = await backup({ uploadsDir, backupsDir });
        const snapshot = JSON.parse(fs.readFileSync(path.join(folder, "snapshot.json"), "utf8"));
        snapshot.profiles.push({ user_id: 2147483647 });
        fs.writeFileSync(path.join(folder, "snapshot.json"), JSON.stringify(snapshot));
        await expect(restore({ folder, uploadsDir, backupsDir })).rejects.toThrow();
        expect(fs.readFileSync(path.join(uploadsDir, "keep.txt"), "utf8")).toBe("live upload");
        expect(await scalar<number>("SELECT COUNT(*) FROM users")).toBe(count);
    });

    it("keeps successive backups in separate folders", async () => {
        const root = tempDir();
        const options = { uploadsDir: path.join(root, "uploads"), backupsDir: path.join(root, "backups") };
        const first = await backup(options), second = await backup(options);
        expect(first.folder).not.toBe(second.folder);
    });
});
