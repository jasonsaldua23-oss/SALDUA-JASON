import { expect, test } from "@playwright/test";
import { ADMIN, createMember, signIn, uniqueEmail } from "./helpers";

test("a graduate answers the tracer survey; follow-up questions depend on the answers", async ({ page }, testInfo) => {
    const email = uniqueEmail("tracer", testInfo.project.name);
    await createMember(email, "active");
    await signIn(page, email);
    await page.goto("/tracer");

    await page.getByRole("radio", { name: "Female" }).check();
    await page.getByRole("radio", { name: "Single" }).check();
    await page.getByLabel(/Present address/).fill("Malolos, Bulacan");
    await page.getByRole("group", { name: /further study/ }).getByRole("radio", { name: "No" }).check();

    const employed = page.getByRole("group", { name: /Are you presently employed/ });
    await employed.getByRole("radio", { name: "No", exact: true }).check();
    await expect(page.getByRole("group", { name: /Main reason you are not employed/ })).toBeVisible();
    await expect(page.getByRole("group", { name: /Present gross monthly income/ })).toHaveCount(0);

    await employed.getByRole("radio", { name: "Yes" }).check();
    await expect(page.getByRole("group", { name: /Main reason you are not employed/ })).toHaveCount(0);
    await page.getByRole("button", { name: "Save my answers" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Please answer the highlighted questions.");

    await page.getByRole("radio", { name: "Regular or permanent" }).check();
    await page.getByRole("radio", { name: "Professional, technical or supervisory" }).check();
    await page.getByRole("radio", { name: "Local" }).check();
    await page.getByRole("group", { name: /related to your degree/ }).getByRole("radio", { name: "Yes" }).check();
    await page.getByRole("radio", { name: "₱20,000 to ₱24,999" }).check();
    await page.getByRole("radio", { name: "1 to 6 months" }).check();
    await page.getByRole("radio", { name: "Through Skillbridge" }).check();
    await page.getByRole("checkbox", { name: "Problem solving" }).check();
    await page.getByRole("button", { name: "Save my answers" }).click();
    await expect(page.getByText(/Employment status: Employed, relevant field/).first()).toBeVisible();
});

test("career services posts an announcement and an event that members then see", async ({ page, browser }, testInfo) => {
    const title = `Job fair ${Date.now().toString(36)}`;
    await signIn(page, ADMIN.email);
    await page.goto("/admin/events/new");
    await page.getByLabel("Event name").fill(title);
    await page.getByLabel("Description").fill("Meet employers hiring graduates of every program. Bring your résumé.");
    await page.getByLabel("Starts (Philippine time)").fill("2030-03-02T09:00");
    await page.getByLabel("Where").fill("Campus gymnasium");
    await page.getByRole("button", { name: "Add event" }).click();
    await expect(page).toHaveURL(/\/admin\/events\?saved=1$/);
    await expect(page.getByRole("main")).toContainText(title);

    await page.goto("/admin/announcements/new");
    await page.getByLabel("Title").fill(`${title} reminder`);
    await page.getByLabel("Announcement", { exact: true }).fill("Registration is now open for all graduates.");
    await page.getByLabel("Who sees it").selectOption("alumni");
    await page.getByRole("button", { name: "Post announcement" }).click();
    await expect(page).toHaveURL(/\/admin\/announcements\?saved=1$/);

    const email = uniqueEmail("eventgoer", testInfo.project.name);
    await createMember(email, "active");
    const context = await browser.newContext();
    const member = await context.newPage();
    await signIn(member, email);
    await member.goto("/events");
    await expect(member.getByRole("list", { name: "Upcoming events" })).toContainText(title);
    await expect(member.getByRole("region", { name: "Announcements" })).toContainText(`${title} reminder`);
    await context.close();
});

test("tracer results hide small groups and download as CSV", async ({ page }) => {
    await signIn(page, ADMIN.email);
    await page.goto("/admin/tracer?batch=1990");
    await expect(page.getByRole("status")).toContainText("so its answers are hidden");
    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: /Download CSV/ }).click();
    expect((await download).suggestedFilename()).toMatch(/^skillbridge-tracer-\d{4}-\d{2}-\d{2}\.csv$/);
});
