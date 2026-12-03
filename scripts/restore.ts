// npm run db:restore -- data/backups/<date-time> --yes
import fs from "node:fs";
import path from "node:path";
import { restore } from "@/lib/backup";
import { closeDb, DATA_DIR } from "@/lib/db";
import { uploadDir } from "@/lib/files";

const args = process.argv.slice(2);
const folder = args.find((arg) => !arg.startsWith("--"));

if (!folder || !fs.existsSync(path.join(folder, "manifest.json"))) {
    console.error("Usage: npm run db:restore -- data/backups/<date-time> --yes   (the folder must contain manifest.json)");
    process.exit(1);
}
if (!args.includes("--yes")) {
    console.error(`This replaces the database and uploaded files with the backup in ${folder}.`);
    console.error("Stop the app first, then run the same command with --yes. Your current data is moved aside, not deleted.");
    process.exit(1);
}

restore({ folder, uploadsDir: uploadDir(), backupsDir: path.join(DATA_DIR, "backups") })
    .then(async (result) => {
        console.log(`Restored the backup from ${result.manifest.createdAt}: ${result.rows.users ?? 0} accounts.`);
        if (result.applied.length) console.log(`Brought it up to date with: ${result.applied.join(", ")}`);
        console.log(`Your previous data was moved to ${result.aside}`);
        await closeDb();
    })
    .catch(async (error) => {
        console.error(`Restore failed: ${error instanceof Error ? error.message : error}`);
        await closeDb();
        process.exit(1);
    });
