import { expect, test } from "@playwright/test";
import {
    ADMIN, PASSWORD, createMember, enterSignInCode, formAlert, latestLink, latestSignInCode, signIn, signOut, submitSignIn, uniqueEmail,
} from "./helpers";

test("signed-out visitors are sent to sign in from members' pages, then back to where they were going", async ({ page }, testInfo) => {
    const email = uniqueEmail("return", testInfo.project.name);
    await createMember(email, "active");

    await page.goto("/network");
    await expect(page).toHaveURL(/\/login\?next=%2Fnetwork$/);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await enterSignInCode(page, email);
    await expect(page).toHaveURL(/\/network$/);
});

test("signing in on a new device needs the emailed code; a trusted device does not", async ({ page }, testInfo) => {
    const email = uniqueEmail("twostep", testInfo.project.name);
    await createMember(email, "active");

    // the password alone does not sign in: a code is emailed
    await submitSignIn(page, email);
    await expect(page).toHaveURL(/\/login\/code$/);
    await expect(page.getByRole("heading", { name: "Enter your sign-in code" })).toBeVisible();
    await page.goto("/network");
    await expect(page).toHaveURL(/\/login\?next=%2Fnetwork$/);

    // a wrong code is refused and counted; the right one signs in and can trust this device
    await page.goto("/login/code");
    await page.getByLabel("6-digit code").fill((await latestSignInCode(email)) === "000000" ? "111111" : "000000");
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByText("That code is not right. 4 tries left.")).toBeVisible();
    await enterSignInCode(page, email, { trust: true });
    await expect(page).toHaveURL(/\/feed$/);

    // signed out and back in on the same, now trusted, device: no code
    await signOut(page);
    await submitSignIn(page, email);
    await expect(page).toHaveURL(/\/feed$/);

    // forgetting trusted devices brings the code back
    await page.goto("/settings");
    await page.getByRole("button", { name: "Forget all trusted devices" }).click();
    await expect(page.getByText("This device is not trusted")).toBeVisible();
    await signOut(page);
    await submitSignIn(page, email);
    await expect(page).toHaveURL(/\/login\/code$/);
});

test("a graduate signs up, confirms their email, is verified by an admin and gets full access", async ({ page }, testInfo) => {
    const email = uniqueEmail("journey", testInfo.project.name);

    // sign up: only graduates and employers can join
    await page.goto("/signup");
    await expect(page.getByText("Student", { exact: true })).toHaveCount(0);
    await page.getByText("Graduate", { exact: true }).click();
    await page.getByLabel("First name").fill("Juan");
    await page.getByLabel("Last name").fill("Dela Cruz");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Agree and join" }).click();
    await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

    // the app is locked until the email is confirmed
    await page.goto("/feed");
    await expect(page).toHaveURL(/\/verify-email$/);

    // confirm, then give the required details: nothing else opens until they are sent
    await page.goto(await latestLink(email, "verify-email"));
    await expect(page).toHaveURL(/\/onboarding$/);
    await page.goto("/feed");
    await expect(page).toHaveURL(/\/onboarding$/);

    // part 1: about you (the name comes from the sign-up form)
    await expect(page.getByLabel("First name")).toHaveValue("Juan");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText("Enter your date of birth.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "About you" })).toBeVisible();
    await page.getByLabel("Date of birth").fill(`${new Date().getFullYear() - 24}-05-14`);
    await expect(page.getByText(/You are 2[34] years old\./)).toBeVisible();
    await page.getByLabel("Mobile number").fill("0917 123 4567");
    await page.getByLabel("Where you live now").fill("Malolos, Bulacan");
    await page.getByRole("button", { name: "Continue" }).click();

    // part 2: education
    await expect(page.getByRole("heading", { name: "Education" })).toBeVisible();
    await page.getByLabel("School you graduated from").fill("Bulacan State University – Malolos Campus");
    await page.getByLabel("Degree program").fill("BS Nursing");
    await page.getByLabel("Year you graduated").fill(String(new Date().getFullYear() - 2));
    await page.getByLabel("Student ID number you had").fill("2020-01127");
    await page.getByRole("button", { name: "Continue" }).click();

    // part 3: work and goals; the job is asked only once they say they are working
    await expect(page.getByRole("heading", { name: "Work and goals" })).toBeVisible();
    await page.getByRole("button", { name: "Finish signing up" }).click();
    await expect(page.getByText("Choose your present employment status.")).toBeVisible();
    await page.getByLabel("Employed, in work related to my degree").check();
    await page.getByLabel("Job title").fill("Staff Nurse");
    await page.getByLabel("Employer").fill("Bulacan Riverside Hospital");
    await page.getByLabel("Job you are aiming for").fill("Senior Staff Nurse");
    await page.getByLabel("Healthcare & Nursing").check();
    await page.getByLabel("Bulacan", { exact: true }).check();
    await page.getByRole("button", { name: "Finish signing up" }).click();

    // in: a one-time welcome, and a reminder that verification is still to come
    await expect(page).toHaveURL(/\/feed$/);
    const welcome = page.getByRole("dialog", { name: "Welcome to Skillbridge, Juan!" });
    await expect(welcome).toBeVisible();
    await welcome.getByRole("button", { name: "Start exploring" }).click();
    await expect(welcome).toHaveCount(0);
    await expect(page.getByText("Career services is checking your details.")).toBeVisible();
    await page.reload();
    await expect(page.getByText("Career services is checking your details.")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await signOut(page);

    // career services verifies them
    await signIn(page, ADMIN.email);
    await page.goto("/admin/verifications");
    const card = page.getByRole("article", { name: "Juan Dela Cruz" }).filter({ hasText: email });
    await card.getByRole("button", { name: "Verify Juan Dela Cruz" }).click();
    await expect(card).toHaveCount(0);   // verified people leave the queue
    await signOut(page);

    // now verified
    await signIn(page, email);
    await expect(page).toHaveURL(/\/feed$/);
    await expect(page.getByText("Career services is checking your details.")).toHaveCount(0);
    if (!testInfo.project.name.includes("phone")) await expect(page.getByText("Verified", { exact: true })).toBeVisible();
});

test("career services can send an account back with a note, and the person can correct it", async ({ page }, testInfo) => {
    const email = uniqueEmail("sendback", testInfo.project.name);
    await createMember(email, "pending");

    await signIn(page, ADMIN.email);
    await page.goto("/admin/verifications");
    const card = page.getByRole("article").filter({ hasText: email });
    await card.getByRole("button", { name: "Send back Test Member" }).click();
    await card.getByLabel("What should Test Member correct?").fill("Your ID number does not match our records.");
    await card.getByRole("button", { name: "Send back" }).click();
    await expect(page.getByRole("article").filter({ hasText: email })).toHaveCount(0);
    await signOut(page);

    await signIn(page, email);
    await page.goto("/pending");
    await expect(page.getByText("Your ID number does not match our records.")).toBeVisible();
    await page.getByRole("link", { name: "Correct my details" }).click();
    // everything sent before is filled in; only the ID number needs fixing
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel("Student ID number you had").fill("2019-00418");
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Send my details again" }).click();
    await expect(page).toHaveURL(/\/feed$/);
    await expect(page.getByText("Career services is checking your details.")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);   // the welcome is only for new sign-ups
});

test("five wrong passwords lock the account for a while", async ({ page }, testInfo) => {
    const email = uniqueEmail("lockout", testInfo.project.name);
    await createMember(email, "active");

    for (let attempt = 1; attempt <= 4; attempt++) {
        await submitSignIn(page, email, "Wrong2026xx");
        await expect(formAlert(page)).toContainText("do not match");
    }
    await submitSignIn(page, email, "Wrong2026xx");
    await expect(formAlert(page)).toContainText("Too many failed attempts");
    await submitSignIn(page, email, PASSWORD);
    await expect(formAlert(page)).toContainText("Too many failed attempts");
});

test("a forgotten password can be reset with the emailed link", async ({ page }, testInfo) => {
    const email = uniqueEmail("reset", testInfo.project.name);
    await createMember(email, "active");

    await page.goto("/login");
    await page.getByRole("link", { name: "Forgot password?" }).click();
    // the sign-in page has an Email box too: wait for the new page before typing
    await expect(page.getByRole("heading", { name: "Forgot your password?" })).toBeVisible();
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByRole("main").getByRole("status")).toContainText("we sent it a link");

    await page.goto(await latestLink(email, "reset-password"));
    await page.getByLabel("New password", { exact: true }).fill("NewBridge2027");
    await page.getByLabel("Type the new password again").fill("NewBridge2027");
    await page.getByRole("button", { name: "Save new password" }).click();
    await expect(page.getByRole("main").getByRole("status")).toContainText("Your password was changed");

    await submitSignIn(page, email, PASSWORD);
    await expect(formAlert(page)).toContainText("do not match");
    await signIn(page, email, "NewBridge2027");
    await expect(page).toHaveURL(/\/feed$/);

    // the link works only once
    await page.goto(await latestLink(email, "reset-password"));
    await expect(page.getByRole("heading", { name: "This link no longer works" })).toBeVisible();
});

test("members can change their password in settings", async ({ page }, testInfo) => {
    const email = uniqueEmail("change", testInfo.project.name);
    await createMember(email, "active");
    await signIn(page, email);

    await page.goto("/settings");
    await page.getByLabel("Current password").fill("Wrong2026xx");
    await page.getByLabel("New password", { exact: true }).fill("NewBridge2027");
    await page.getByLabel("Type the new password again").fill("NewBridge2027");
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page.getByText("That is not your current password.")).toBeVisible();

    await page.getByLabel("Current password").fill(PASSWORD);
    await page.getByLabel("New password", { exact: true }).fill("NewBridge2027");
    await page.getByLabel("Type the new password again").fill("NewBridge2027");
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page.getByRole("main").getByRole("status")).toContainText("Password changed");

    await signOut(page);
    await signIn(page, email, "NewBridge2027");
    await expect(page).toHaveURL(/\/feed$/);
});

test("the sign-up form explains what is missing", async ({ page }) => {
    await page.goto("/signup");
    await page.getByRole("button", { name: "Agree and join" }).click();
    await expect(page.getByText("Choose how you will use Skillbridge.")).toBeVisible();
    await expect(page.getByText("Enter your first name.")).toBeVisible();
    await expect(page.getByText("Use at least 10 characters.")).toBeVisible();
    await expect(page.getByText("You need to agree to continue.")).toBeVisible();
    await expect(page.getByLabel("First name")).toHaveAttribute("aria-invalid", "true");
});

test("only admins can open the admin area", async ({ page }, testInfo) => {
    const email = uniqueEmail("notadmin", testInfo.project.name);
    await createMember(email, "active");
    await signIn(page, email);

    const response = await page.goto("/admin/verifications");
    expect(response?.status()).toBe(404);
});

test("people see only their own emails in the local inbox", async ({ page }, testInfo) => {
    const email = uniqueEmail("inbox", testInfo.project.name);
    await createMember(email, "active");

    expect((await page.goto("/dev/mailbox"))?.status()).toBe(404);

    await page.goto("/forgot-password");
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByRole("main").getByRole("status")).toBeVisible();

    await signIn(page, email);
    await page.goto("/dev/mailbox");
    await expect(page.getByRole("article", { name: "Reset your Skillbridge password" })).toBeVisible();
    await expect(page.getByText(ADMIN.email)).toHaveCount(0);
});
