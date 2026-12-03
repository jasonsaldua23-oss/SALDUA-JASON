import { expect, test } from "@playwright/test";
import { createPost } from "@/models/post.model";
import { ADMIN, createMember, formAlert, signIn, submitSignIn, uniqueEmail, uniqueName } from "./helpers";

test("a member reports a post and career services hides it", async ({ page, browser }, testInfo) => {
    const project = testInfo.project.name;
    const author = await createMember(uniqueEmail("spammer", project), "active", uniqueName("Spammer"));
    const body = `Earn ₱50,000 a week from home ${Date.now().toString(36)}`;
    const postId = await createPost(author, { body, imageFileId: null, linkUrl: "", repostOf: null });

    const reporterEmail = uniqueEmail("reporter", project);
    await createMember(reporterEmail, "active");
    await signIn(page, reporterEmail);
    await page.goto(`/posts/${postId}`);
    await page.getByRole("button", { name: "More options for this post" }).click();
    await page.getByRole("menuitem", { name: "Report post" }).click();
    await page.getByRole("radio", { name: "Spam or scam" }).check();
    await page.getByRole("button", { name: "Send report" }).click();
    await expect(page.getByText("Thanks for telling us.")).toBeVisible();

    const adminContext = await browser.newContext();
    const admin = await adminContext.newPage();
    await signIn(admin, ADMIN.email);
    await admin.goto("/admin/reports");
    const report = admin.getByRole("listitem").filter({ hasText: body });
    await expect(report).toContainText("Spam or scam");
    await report.getByRole("button", { name: "Hide post" }).click();
    await expect(admin.getByRole("listitem").filter({ hasText: body })).toHaveCount(0);
    await adminContext.close();

    await page.goto(`/posts/${postId}`);
    await expect(page.getByText(body)).toHaveCount(0);
});

test("career services suspends an account, which can no longer sign in, then reinstates it", async ({ page }, testInfo) => {
    const name = uniqueName("Suspend");
    const email = uniqueEmail("suspend", testInfo.project.name);
    await createMember(email, "active", name);

    await signIn(page, ADMIN.email);
    await page.goto(`/admin/users?q=${encodeURIComponent(name.lastName)}`);
    await page.getByRole("button", { name: `Suspend ${name.firstName} ${name.lastName}` }).click();
    await expect(page.getByText(`${name.firstName} is suspended and signed out.`)).toBeVisible();
    await expect(page.getByRole("button", { name: `Reinstate ${name.firstName} ${name.lastName}` })).toBeVisible();

    const context = await page.context().browser()!.newContext();
    const member = await context.newPage();
    await submitSignIn(member, email);
    await expect(formAlert(member)).toContainText("This account is suspended.");

    await page.getByRole("button", { name: `Reinstate ${name.firstName} ${name.lastName}` }).click();
    await expect(page.getByText(`${name.firstName} can use Skillbridge again.`)).toBeVisible();
    await signIn(member, email);
    await expect(member).toHaveURL(/\/feed$/);
    await context.close();
});

test("career services decisions show in the audit log, which only career services can open", async ({ page, browser }, testInfo) => {
    const email = uniqueEmail("audited", testInfo.project.name);
    const name = uniqueName("Audit");
    await createMember(email, "active", name);

    // a member cannot open the audit log
    const context = await browser.newContext();
    const member = await context.newPage();
    await signIn(member, email);
    await member.goto("/admin/audit");
    await expect(member.getByRole("heading", { name: "Audit log" })).toHaveCount(0);
    await context.close();

    await signIn(page, ADMIN.email);
    await page.goto(`/admin/users?q=${encodeURIComponent(name.lastName)}`);
    await page.getByRole("button", { name: `Suspend ${name.firstName} ${name.lastName}` }).click();
    await expect(page.getByText(`${name.firstName} is suspended and signed out.`)).toBeVisible();

    await page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Audit log" }).click();
    await expect(page.getByRole("heading", { name: "Audit log" })).toBeVisible();
    await page.getByLabel("Name, email, item or IP address").fill(name.lastName);
    await page.getByRole("button", { name: "Filter" }).click();
    await expect(page.getByText("Account suspended", { exact: true })).toBeVisible();
    await expect(page.getByText(`By Career Services (${ADMIN.email})`).first()).toBeVisible();
    // the member's own sign-in is there too
    await expect(page.getByText("Signed in", { exact: true }).first()).toBeVisible();
});
