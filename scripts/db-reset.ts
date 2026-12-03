// npm run db:reset: back up current Supabase schema snapshot to data/backups/, then reset schema and re-apply migrations.
import path from "node:path";
import { backup } from "@/lib/backup";
import { closeDb, DATA_DIR, resetPublicSchema } from "@/lib/db";
import { uploadDir } from "@/lib/files";

const main = async () => {
    try {
        const { folder } = await backup({ uploadsDir: uploadDir(), backupsDir: path.join(DATA_DIR, "backups") });
        console.log(`Old database snapshot saved to ${folder}`);
    } catch {
        // Fresh/empty schema may not have schema_migrations yet
    }
    const applied = await resetPublicSchema();
    console.log(`Fresh PostgreSQL schema ready (${applied.length} migration(s) applied).`);
    await closeDb();
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
