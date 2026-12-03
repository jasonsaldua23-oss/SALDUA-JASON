import { expect, type Page } from "@playwright/test";
import { createAccount } from "@/lib/auth/service";
import { listOutbox } from "@/lib/mail";
import { saveAlumniDetails, saveCareerPreferences, saveEmployerDetails, saveGraduateDetails } from "@/models/profile.model";
import { findUserRowByEmail, markSubmitted, setVerificationDecision } from "@/models/user.model";

export const PASSWORD = "Bridge2026x";
export const ADMIN = { email: "admin@e2e.test", password: PASSWORD };

let counter = 0;
// unique per test and per browser project, since desktop and phone runs share one database
export const uniqueEmail = (label: string, project: string) => `${label}.${project}.${Date.now()}.${++counter}@e2e.test`;

// the path (without the address) of the newest link of this kind emailed to someone
export const latestLink = async (email: string, kind: "verify-email" | "reset-password") => {
    for (const message of await listOutbox(email)) {
        const match = message.bodyText.match(new RegExp(`https?://[^/\\s]+(/${kind}/[A-Za-z0-9_-]+)`));
        if (match) return match[1];
    }
    throw new Error(`No ${kind} link sent to ${email}`);
}

// a name nobody else in the test database has, e.g. { firstName: "Feed", lastName: "Kx3b9" }
export const uniqueName = (firstName: string) => ({ firstName, lastName: `T${Date.now().toString(36)}${++counter}` });

// an alumni account straight in the database, at whatever stage the test needs
export const createMember = async (email: string, stage: "pending" | "active", name = { firstName: "Test", lastName: "Member" }) => {
    const id = await createAccount({ role: "alumni", ...name, email, password: PASSWORD, status: "onboarding", emailVerified: true });
    await saveAlumniDetails(id, { idNumber: "2020-01127", school: "Bulacan State University – Meneses Campus", program: "Computer Technology", gradYear: 2024 });
    // the details every graduate gives at sign-up
    await saveGraduateDetails(id, {
        birthDate: "2002-03-15", mobile: "+639171234567", location: "Malolos, Bulacan", employmentStatus: "Seeking employment",
        jobTitle: "", employerName: "", careerGoal: "IT Support Specialist",
    });
    await saveCareerPreferences(id, ["Computing & IT"], ["Bulacan"]);
    await markSubmitted(id);
    if (stage === "active") await setVerificationDecision(id, (await findUserRowByEmail(ADMIN.email))!.id, "active");
    return id;
}

// a verified employer account straight in the database
export const createEmployer = async (email: string, orgName: string, name = { firstName: "Hiring", lastName: "Manager" }) => {
    const id = await createAccount({ role: "employer", ...name, email, password: PASSWORD, status: "onboarding", emailVerified: true });
    await saveEmployerDetails(id, { orgName, industry: "Manufacturing", website: "", region: "Bulacan", about: "", contactTitle: "HR Officer" });
    await markSubmitted(id);
    await setVerificationDecision(id, (await findUserRowByEmail(ADMIN.email))!.id, "active");
    return id;
}

// fills in and sends the sign-in form; use for attempts that are expected to fail
export const submitSignIn = async (page: Page, email: string, password = PASSWORD) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
}

// the newest sign-in code emailed to someone
export const latestSignInCode = async (email: string) => {
    for (const message of await listOutbox(email)) {
        const match = message.bodyText.match(/sign-in code: (\d{6})/);
        if (match) return match[1];
    }
    throw new Error(`No sign-in code sent to ${email}`);
}

// step 2 of signing in on a device that is not trusted: types the emailed code
export const enterSignInCode = async (page: Page, email: string, { trust = false } = {}) => {
    await expect(page).toHaveURL(/\/login\/code$/);
    await page.getByLabel("6-digit code").fill(await latestSignInCode(email));
    if (trust) await page.getByLabel(/Trust this device/).check();
    await page.getByRole("button", { name: "Confirm" }).click();
}

// signs in (with the emailed code when the device is not trusted) and waits until it has worked,
// so the next navigation does not cancel it
export const signIn = async (page: Page, email: string, password = PASSWORD) => {
    await submitSignIn(page, email, password);
    await page.waitForURL((url) => url.pathname !== "/login");
    if (new URL(page.url()).pathname === "/login/code") {
        await enterSignInCode(page, email);
        await page.waitForURL((url) => !url.pathname.startsWith("/login"));
    }
}

// the form's own message (Next.js also keeps an empty role="alert" route announcer outside <main>)
export const formAlert = (page: Page) => page.getByRole("main").getByRole("alert");

export const signOut = async (page: Page) => {
    await page.getByRole("button", { name: "Open your account menu" }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);
}
