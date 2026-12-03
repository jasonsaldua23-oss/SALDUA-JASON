// npm run db:backup: copies the Supabase PostgreSQL data snapshot and uploaded files to data/backups/<date-time>/
import path from "node:path";
import { backup } from "@/lib/backup";
import { closeDb, DATA_DIR } from "@/lib/db";
import { uploadDir } from "@/lib/files";

backup({ uploadsDir: uploadDir(), backupsDir: path.join(DATA_DIR, "backups") })
    .then(async ({ folder, manifest }) => {
        const people = manifest.rows.users ?? 0;
        console.log(`Backup saved to ${folder}`);
        console.log(`  ${people} accounts, ${Object.keys(manifest.rows).length} tables, ${manifest.uploads} uploaded files, ${manifest.migrations.length} migrations`);
        console.log("The encryption key is not in the backup. Keep a copy of data/encryption.key (or DATA_ENCRYPTION_KEY) somewhere safe and separate.");
        await closeDb();
    })
    .catch(async (error) => {
        console.error(`Backup failed: ${error instanceof Error ? error.message : error}`);
        await closeDb();
        process.exit(1);
    });
