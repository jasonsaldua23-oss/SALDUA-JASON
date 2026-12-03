import { expect, test, type Page } from "@playwright/test";
import { pluck } from "@/lib/db";
import { createAccount } from "@/lib/auth/service";
import { listOutbox } from "@/lib/mail";
import { saveEvent } from "@/models/campus.model";
import { listCertifications, saveCertification } from "@/models/certification.model";
import { evidenceByCertification } from "@/models/evidence.model";
import { createJob } from "@/models/job.model";
import { setNoneYet, updateAbout, updateIntro } from "@/models/profile.model";
import { setUserSkill } from "@/models/skill.model";
import { findUserRowByEmail } from "@/models/user.model";
import { ADMIN, PASSWORD, createEmployer, createMember, signIn, submitSignIn, uniqueEmail, uniqueName } from "./helpers";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

const activeSkills = (count: number) =>
    pluck<number>("SELECT id FROM skills WHERE active = 1 ORDER BY id LIMIT $1", [count]);

const createAdmin = (email: string) =>
    createAccount({ role: "admin", firstName: "Career", lastName: "Staff", email, password: PASSWORD, status: "active", emailVerified: true });

const expectNav = async (page: Page, names: string[]) => {
    const links = page.getByRole("navigation", { name: "Main" }).getByRole("list").first().getByRole("link");
    await expect(links).toHaveCount(names.length);
    for (let i = 0; i < names.length; i++) await expect(links.nth(i)).toHaveAccessibleName(new RegExp(`^${names[i]}( ?, \\d+ new)?$`));
};

const notFoundFor = async (page: Page, paths: string[]) => {
    for (const path of paths) {
        const response = await page.goto(path);
        expect(response?.status(), `${path} should return 404`).toBe(404);
    }
};

test("faculty and reviewer roles see only their own pages and reports", async ({ page, browser }, testInfo) => {
    const project = testInfo.project.name;

    // faculty
    const facultyEmail = uniqueEmail("staff-faculty", project);
    await createAccount({ role: "faculty", firstName: "Liza", lastName: "Ramos", email: facultyEmail, password: PASSWORD, status: "active", emailVerified: true });
    await signIn(page, facultyEmail);
    await expect(page).toHaveURL(/\/outcomes$/);
    await expectNav(page, ["Outcomes", "Tracer results", "Events"]);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Graduate outcomes");

    const empCsv = await page.request.get("/api/reports/employment.csv");
    expect(empCsv.status()).toBe(200);
    expect(empCsv.headers()["content-type"]).toContain("text/csv");
    const tracerCsv = await page.request.get("/api/admin/tracer.csv");
    expect(tracerCsv.status()).toBe(200);
    await notFoundFor(page, ["/feed", "/jobs", "/network", "/messaging", "/admin", "/review"]);

    // reviewer
    const reviewerContext = await browser.newContext();
    const reviewer = await reviewerContext.newPage();
    const reviewerEmail = uniqueEmail("staff-reviewer", project);
    await createAccount({ role: "reviewer", firstName: "Rey", lastName: "Santos", email: reviewerEmail, password: PASSWORD, status: "active", emailVerified: true });
    await signIn(reviewer, reviewerEmail);
    await expect(reviewer).toHaveURL(/\/review$/);
    await expectNav(reviewer, ["Review cases"]);
    await expect(reviewer.getByRole("heading", { level: 1, name: "Review cases" })).toBeVisible();
    expect((await reviewer.request.get("/api/reports/employment.csv")).status()).toBe(403);
    await notFoundFor(reviewer, ["/feed", "/events", "/outcomes", "/jobs", "/admin"]);
    await reviewerContext.close();
});

test("evaluation flow: graduate consent, understanding check, questionnaire, cases and blinded rating", async ({ page, browser }, testInfo) => {
    const project = testInfo.project.name;
    const employerId = await createEmployer(uniqueEmail("eval-emp", project), "Eval Corp");
    const skillIds = await activeSkills(5);
    const jobIds: number[] = [];
    for (let i = 0; i < 5; i++) {
        jobIds.push(await createJob(employerId, {
            orgName: "Eval Corp", title: `Support Role ${i + 1} (${project})`, description: "Help users solve computer and network issues.",
            careerArea: "Computing & IT", region: "Bulacan", location: "Malolos", workMode: "onsite", jobType: "full_time", minYears: 0, salary: "",
            closesOn: null, skills: [{ skillId: skillIds[i], level: 2, essential: true }, { skillId: skillIds[(i + 1) % 5], level: 1, essential: false }],
            credentials: [],
        }));
    }

    const gradName = uniqueName("EvalGrad");
    const gradEmail = uniqueEmail("eval-grad", project);
    const gradId = await createMember(gradEmail, "active", gradName);
    await updateIntro(gradId, { ...gradName, headline: "IT Support Graduate", location: "Malolos, Bulacan" });
    await updateAbout(gradId, "Hands-on IT technician.");
    await setNoneYet(gradId, "experience", true);
    await setNoneYet(gradId, "certifications", true);
    for (const id of skillIds.slice(0, 3)) await setUserSkill(gradId, id, 2);

    // graduate joins evaluation in Settings
    await signIn(page, gradEmail);
    await page.goto("/settings");
    await page.getByRole("button", { name: "I agree to take part" }).click();
    await expect(page.getByText("You are taking part. Thank you!")).toBeVisible();

    // understanding check on a job page
    await page.goto(`/jobs/${jobIds[0]}`);
    const checkSection = page.getByRole("region", { name: "Check your understanding" });
    await expect(checkSection).toBeVisible();
    const fieldsets = checkSection.locator("fieldset");
    const qCount = await fieldsets.count();
    expect(qCount).toBeGreaterThan(0);
    for (let i = 0; i < qCount; i++) {
        await fieldsets.nth(i).getByLabel("Met", { exact: true }).check();
    }
    await checkSection.getByRole("button", { name: "Check my answers" }).click();
    await expect(checkSection.getByText(/of \d+ right\./)).toBeVisible();

    // evaluation questionnaire
    await page.goto("/career/feedback");
    const qFieldsets = page.getByRole("region", { name: "Questions" }).locator("fieldset");
    await expect(qFieldsets).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
        await qFieldsets.nth(i).getByLabel("Agree", { exact: true }).check();
    }
    await page.getByRole("button", { name: "Send my answers" }).click();
    await expect(page.getByText(/You sent your answers on/)).toBeVisible();

    // career services freezes weights (if not already frozen by another worker) and creates cases
    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();
    const adminEmail = uniqueEmail("eval-admin", project);
    await createAdmin(adminEmail);
    await signIn(adminPage, adminEmail);
    await adminPage.goto("/admin/evaluation");
    await expect(adminPage.getByRole("heading", { name: "Set up cases" })).toBeVisible();
    const freezeButton = adminPage.getByRole("button", { name: "Freeze the weights" });
    const createButton = adminPage.getByRole("button", { name: "Create cases for eligible graduates" });
    if (await freezeButton.isVisible()) {
        await freezeButton.click();
        // if the other parallel worker froze weights a moment earlier, reload to pick up the updated state
        if (await createButton.isDisabled()) {
            await adminPage.waitForTimeout(300);
            if (await createButton.isDisabled()) await adminPage.reload();
        }
        await expect(freezeButton).toBeHidden();
    }
    await createButton.click();
    await expect(adminPage.getByRole("region", { name: "Set up cases" })).toContainText(/Cases:\s*[1-9]/);
    await adminContext.close();

    // reviewer opens blinded case, verifies anonymity, and submits ratings
    const reviewerContext = await browser.newContext();
    const reviewerPage = await reviewerContext.newPage();
    const reviewerEmail = uniqueEmail("eval-reviewer", project);
    await createAccount({ role: "reviewer", firstName: "Ana", lastName: "Cruz", email: reviewerEmail, password: PASSWORD, status: "active", emailVerified: true });
    await signIn(reviewerPage, reviewerEmail);
    await reviewerPage.goto("/review");
    await reviewerPage.getByRole("link", { name: /^Rate case \d+/ }).first().click();
    await expect(reviewerPage).toHaveURL(/\/review\/\d+$/);
    await expect(reviewerPage.getByText("An anonymous graduate profile")).toBeVisible();
    await expect(reviewerPage.locator("main")).not.toContainText(gradName.lastName);

    const jobFieldsets = reviewerPage.locator("form fieldset");
    const jobCount = await jobFieldsets.count();
    expect(jobCount).toBeGreaterThanOrEqual(5);
    for (let i = 0; i < jobCount; i++) {
        await jobFieldsets.nth(i).getByLabel(i % 2 === 0 ? "Yes" : "No", { exact: true }).check();
    }
    await reviewerPage.getByRole("button", { name: "Save ratings" }).click();
    await expect(reviewerPage).toHaveURL(/\/review\?saved=1$/);
    await expect(reviewerPage.getByText("Ratings saved. Thank you!")).toBeVisible();
    await reviewerContext.close();
});

test("graduate uploads certificate proof, career services approves it, and other members see it checked", async ({ page, browser }, testInfo) => {
    const project = testInfo.project.name;
    const gradName = uniqueName("CertGrad");
    const gradEmail = uniqueEmail("proof-grad", project);
    const gradId = await createMember(gradEmail, "active", gradName);
    const slug = (await findUserRowByEmail(gradEmail))!.slug;
    const saved = await saveCertification(gradId, {
        name: "DOLE 40-hour Basic OSH Training", issuer: "DOLE", issuedMonth: "2024-05", expiresMonth: null, credentialRef: "OSH-2024-99", url: "",
    });
    if (saved !== "saved") throw new Error("Could not seed certification");
    const certId = (await listCertifications(gradId))[0].id;

    await signIn(page, gradEmail);
    await page.goto(`/u/${slug}`);
    const certs = page.getByRole("region", { name: "Certificates and licences" });
    await certs.getByRole("button", { name: "Add proof" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Photo or PDF of the certificate or licence").setInputFiles({ name: "proof.png", mimeType: "image/png", buffer: PNG });
    await dialog.getByRole("button", { name: "Send for checking" }).click();
    await expect(dialog).toBeHidden();
    await expect(certs.getByText("Proof waiting for career services")).toBeVisible();

    const evidence = (await evidenceByCertification(gradId)).get(certId)!;

    // career services approves the proof
    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();
    const adminEmail = uniqueEmail("proof-admin", project);
    await createAdmin(adminEmail);
    await signIn(adminPage, adminEmail);
    await adminPage.goto("/admin/evidence");
    const queueItem = adminPage.getByRole("list", { name: "Proofs waiting for review" }).locator("li").filter({ hasText: gradName.lastName });
    await expect(queueItem).toBeVisible();
    await queueItem.getByRole("button", { name: "Save decision" }).click();
    await expect(queueItem).toHaveCount(0);
    await adminContext.close();

    // graduate sees Checked by career services
    await page.reload();
    await expect(certs.getByText("Checked by career services")).toBeVisible();

    // another member sees Checked by career services, but cannot download the raw proof file
    const viewerContext = await browser.newContext();
    const viewerPage = await viewerContext.newPage();
    const viewerEmail = uniqueEmail("proof-viewer", project);
    await createMember(viewerEmail, "active");
    await signIn(viewerPage, viewerEmail);
    await viewerPage.goto(`/u/${slug}`);
    await expect(viewerPage.getByRole("region", { name: "Certificates and licences" }).getByText("Checked by career services")).toBeVisible();
    expect((await viewerPage.request.get(`/api/evidence/${evidence.fileId}`)).status()).toBe(404);
    await viewerContext.close();
});

test("career services invites an employer who joins and is verified automatically after onboarding", async ({ page, browser }, testInfo) => {
    const project = testInfo.project.name;
    const invitedEmail = uniqueEmail("invited-emp", project);
    const orgName = `Invited Works ${Date.now().toString(36)}`;

    // admin sends the invitation
    const adminEmail = uniqueEmail("invite-admin", project);
    await createAdmin(adminEmail);
    await signIn(page, adminEmail);
    await page.goto("/admin/invites");
    await page.getByLabel("Organization").fill(orgName);
    await page.getByLabel("Contact's email").fill(invitedEmail);
    await page.getByRole("button", { name: "Send invitation" }).click();
    await expect(page.getByText(orgName)).toBeVisible();

    // extract /join/<token> link from local outbox
    const email = (await listOutbox(invitedEmail)).find((m) => m.bodyText.includes("/join/"));
    expect(email).toBeTruthy();
    const joinPath = email!.bodyText.match(/https?:\/\/[^/\s]+(\/join\/[A-Za-z0-9_-]+)/)![1];

    // invited employer joins through the link and completes organization details
    const empContext = await browser.newContext();
    const empPage = await empContext.newPage();
    await empPage.goto(joinPath);
    await expect(empPage.getByRole("heading", { name: `Welcome, ${orgName}` })).toBeVisible();
    await empPage.getByLabel("First name").fill("Elena");
    await empPage.getByLabel("Last name").fill("Invited");
    await empPage.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await empPage.getByLabel(/I agree that Skillbridge/).check();
    await empPage.getByRole("button", { name: "Agree and create the account" }).click();

    await expect(empPage).toHaveURL(/\/onboarding$/);
    await empPage.getByLabel("Organization name").fill(orgName);
    await empPage.getByLabel("Industry").fill("Manufacturing");
    await empPage.getByLabel("Location").selectOption("Bulacan");
    await empPage.getByLabel("Your position").fill("HR Manager");
    await empPage.getByRole("button", { name: "Save and start hiring" }).click();

    // verified immediately: lands on Hiring (dismiss one-time welcome dialog) and can post jobs
    await expect(empPage).toHaveURL(/\/hiring$/);
    await empPage.getByRole("button", { name: "Start exploring" }).click();
    await expect(empPage.getByRole("heading", { level: 1, name: "Hiring" })).toBeVisible();
    await expect(empPage.getByText("Hiring opens after verification")).toHaveCount(0);
    await empContext.close();
});

test("event RSVPs, capacity, calendar export, and admin attendee list work end to end", async ({ page, browser }, testInfo) => {
    const project = testInfo.project.name;
    const adminId = (await findUserRowByEmail(ADMIN.email))!.id;
    const title = `RSVP Job Fair ${Date.now().toString(36)}`;
    const eventId = await saveEvent(adminId, {
        title, description: "Bring your resume.", startsAt: new Date(Date.now() + 10 * 86_400_000).toISOString(),
        endsAt: new Date(Date.now() + 10 * 86_400_000 + 3 * 3_600_000).toISOString(),
        location: "Main Hall", linkUrl: "", audience: "all", capacity: 2,
    });

    const gradName = uniqueName("RsvpGrad");
    const gradEmail = uniqueEmail("rsvp-grad", project);
    await createMember(gradEmail, "active", gradName);

    await signIn(page, gradEmail);
    await page.goto("/events");
    const article = page.getByRole("article", { name: title });
    await expect(article).toContainText("0 going · 0 interested · 2 places left");
    await article.getByRole("button", { name: `Going to ${title}` }).click();
    await expect(article).toContainText("1 going · 0 interested · 1 place left");

    // .ics calendar download
    const ics = await page.request.get(`/api/events/${eventId}/ics`);
    expect(ics.status()).toBe(200);
    expect(ics.headers()["content-type"]).toContain("text/calendar");
    expect(await ics.text()).toContain("BEGIN:VCALENDAR");

    // career services sees the attendee and downloads CSV
    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();
    const adminEmail = uniqueEmail("rsvp-admin", project);
    await createAdmin(adminEmail);
    await signIn(adminPage, adminEmail);
    await adminPage.goto(`/admin/events/${eventId}/attendees`);
    await expect(adminPage.getByText(`${gradName.firstName} ${gradName.lastName}`)).toBeVisible();
    const csv = await adminPage.request.get(`/api/admin/events/${eventId}/attendees.csv`);
    expect(csv.status()).toBe(200);
    expect(await csv.text()).toContain(gradEmail);
    await adminContext.close();
});

test("settings: read receipts toggle, dark mode, data export and account deletion", async ({ page }, testInfo) => {
    const email = uniqueEmail("mydata", testInfo.project.name);
    await createMember(email, "active");
    await signIn(page, email);
    await page.goto("/settings");

    // read receipts privacy switch
    await expect(page.getByText("Read receipts and typing are on.")).toBeVisible();
    await page.getByRole("button", { name: "Turn them off" }).click();
    await expect(page.getByText("Read receipts and typing are off.")).toBeVisible();

    // dark mode switch
    await page.getByText("Dark", { exact: true }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.getByText("Light", { exact: true }).click();
    await expect(page.locator("html")).not.toHaveClass(/dark/);

    // download my data JSON
    const exported = await page.request.get("/api/me/export");
    expect(exported.status()).toBe(200);
    const data = await exported.json();
    expect(data.account.email).toBe(email);

    // delete my account
    await page.locator("summary", { hasText: "Delete my account" }).click();
    await page.getByLabel("Your password").fill(PASSWORD);
    await page.getByLabel("Type DELETE to confirm").fill("DELETE");
    await page.getByRole("button", { name: "Delete my account" }).click();
    await expect(page).toHaveURL(/\/\?account=deleted$/);

    // deleted account can no longer sign in
    await submitSignIn(page, email);
    await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
});
