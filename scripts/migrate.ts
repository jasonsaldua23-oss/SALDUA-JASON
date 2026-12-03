// npm run db:migrate: apply any new files in db/pg-migrations
import { closeDb, migrate } from "@/lib/db";

const main = async () => {
    const applied = await migrate();
    console.log(applied.length ? `Applied ${applied.length} migration(s): ${applied.join(", ")}` : "Database is up to date.");
    await closeDb();
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
