import { closeDb, ensureReady } from "@/lib/db";
import { seedCatalogue } from "@/lib/catalogue";
import { createAccount } from "@/lib/auth/service";
import { findUserRowByEmail } from "@/models/user.model";
import { ADMIN } from "./helpers";

// the fresh test schema needs the skills catalogue and one admin to approve accounts
export default async function globalSetup() {
    await ensureReady();
    await seedCatalogue();
    if (!(await findUserRowByEmail(ADMIN.email))) {
        await createAccount({ role: "admin", firstName: "Career", lastName: "Services", email: ADMIN.email, password: ADMIN.password, status: "active", emailVerified: true });
    }
    await closeDb();
}
