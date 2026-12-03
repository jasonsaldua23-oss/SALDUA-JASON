// npm run create-admin -- "First" "Last" email@example.org "Password123"
import { closeDb, ensureReady } from "@/lib/db";
import { createAccount } from "@/lib/auth/service";
import { passwordSchema } from "@/lib/validation/auth";
import { findUserRowByEmail } from "@/models/user.model";

const [firstName, lastName, email, password] = process.argv.slice(2);

const fail = async (message: string): Promise<never> => {
    console.error(message);
    await closeDb();
    process.exit(1);
}

const main = async () => {
    if (!firstName || !lastName || !email || !password) {
        await fail('Usage: npm run create-admin -- "First" "Last" email@example.org "Password123"');
    }
    const passwordCheck = passwordSchema.safeParse(password);
    if (!passwordCheck.success) await fail(`Password: ${passwordCheck.error.issues[0].message}`);

    await ensureReady();
    if (await findUserRowByEmail(email)) await fail(`An account with ${email} already exists.`);

    await createAccount({ role: "admin", firstName, lastName, email, password, status: "active", emailVerified: true });
    console.log(`Admin ${firstName} ${lastName} <${email}> created. Sign in at /login.`);
    await closeDb();
}

main().catch(async (error) => {
    console.error(error);
    await closeDb();
    process.exit(1);
});
