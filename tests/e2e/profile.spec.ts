import { expect, test, type Page } from "@playwright/test";
import { saveImageUpload } from "@/lib/files";
import { saveCareerPreferences, updateIntro } from "@/models/profile.model";
import { findUserRowByEmail } from "@/models/user.model";
import { createMember, signIn, uniqueEmail } from "./helpers";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

const slugOf = async (email: string) => (await findUserRowByEmail(email))!.slug;

// a signed-in member on their own profile, opened from the account menu
const onOwnProfile = async (page: Page, label: string, project: string) => {
    const email = uniqueEmail(label, project);
    await createMember(email, "active");
    await signIn(page, email);
    await page.getByRole("button", { name: "Open your account menu" }).click();
    await page.getByRole("menuitem", { name: "View profile" }).click();
    await expect(page).toHaveURL(new RegExp(`/u/${await slugOf(email)}$`));
    return email;
}

test("members edit their intro and About summary", async ({ page, isMobile }, testInfo) => {
    await onOwnProfile(page, "intro", testInfo.project.name);

    await page.getByRole("button", { name: "Edit intro" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Headline").fill("Maintenance Technician · Machine Technology graduate");
    await dialog.getByLabel("Location").fill("Malolos, Bulacan");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Maintenance Technician · Machine Technology graduate")).toBeVisible();
    await expect(page.getByText("Malolos, Bulacan")).toBeVisible();

    await page.getByRole("button", { name: "Add an About summary" }).click();
    await page.getByRole("dialog").getByLabel("About").fill("I keep machines running.");
    await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("region", { name: "About" })).toContainText("I keep machines running.");

    if (!isMobile) {
        await page.goto("/feed");
        await expect(page.getByLabel("For you")).toContainText("Maintenance Technician · Machine Technology graduate");
    }
});

test("members add, change and remove work experience", async ({ page }, testInfo) => {
    await onOwnProfile(page, "experience", testInfo.project.name);
    const section = page.getByRole("region", { name: "Experience" });

    await page.getByRole("button", { name: "Add experience" }).click();
    let dialog = page.getByRole("dialog");
    await dialog.getByLabel("Title").fill("Machine Shop Trainee");
    await dialog.getByLabel("Type of work").selectOption("Internship / OJT");
    await dialog.getByLabel("Company or organization").fill("Bulacan Precision Works");
    await dialog.getByLabel("Career area").selectOption("Manufacturing & Production");
    await dialog.getByLabel("Start").fill("2023-03");
    await dialog.getByLabel("End", { exact: true }).fill("2023-01");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog.getByText("The end cannot be before the start.")).toBeVisible();

    await dialog.getByLabel("Start").fill("2023-01");
    await dialog.getByLabel("End", { exact: true }).fill("2023-03");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();
    await expect(section).toContainText("Machine Shop Trainee");
    await expect(section).toContainText("Jan 2023 – Mar 2023 · 3 mos");

    await page.getByRole("button", { name: "Edit Machine Shop Trainee at Bulacan Precision Works" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel("Title").fill("Machine Shop Trainee (OJT)");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(section).toContainText("Machine Shop Trainee (OJT)");

    await page.getByRole("button", { name: "Edit Machine Shop Trainee (OJT) at Bulacan Precision Works" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Remove this experience" }).click();
    await dialog.getByRole("button", { name: "Yes, remove" }).click();
    await expect(section).not.toContainText("Machine Shop Trainee");
});

test("members add skills with a level and change it", async ({ page }, testInfo) => {
    await onOwnProfile(page, "skills", testInfo.project.name);
    const section = page.getByRole("region", { name: "Skills" });

    await page.getByRole("button", { name: "Add a skill" }).click();
    let dialog = page.getByRole("dialog");
    await dialog.getByLabel("Skill").selectOption({ label: "Machine operation" });
    await dialog.getByText("Advanced", { exact: true }).click();
    await dialog.getByRole("button", { name: "Add skill" }).click();
    await expect(dialog).toBeHidden();
    await expect(section.getByRole("listitem").filter({ hasText: "Machine operation" })).toContainText("Advanced");

    await page.getByRole("button", { name: "Edit Machine operation" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByText("Working", { exact: true }).click();
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(section.getByRole("listitem").filter({ hasText: "Machine operation" })).toContainText("Working");
});

test("members upload a profile photo, and files that are not images are refused", async ({ page }, testInfo) => {
    await onOwnProfile(page, "photo", testInfo.project.name);

    await page.getByRole("button", { name: "Change profile photo" }).click();
    let dialog = page.getByRole("dialog");
    await dialog.getByLabel("Choose a photo").setInputFiles({ name: "me.png", mimeType: "image/png", buffer: PNG });
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();
    // the account menu is in the sidebar on computers and the top bar on phones; only one of them shows
    await expect(page.locator('header img[src^="/api/files/"]:visible')).toHaveCount(1);

    await page.getByRole("button", { name: "Change profile photo" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel("Choose a photo").setInputFiles({ name: "fake.png", mimeType: "image/png", buffer: Buffer.from("<html>not an image</html>") });
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog.getByText("Use a JPG, PNG or WebP image.")).toBeVisible();
});

test("other members see a verified profile without edit buttons or private preferences", async ({ page }, testInfo) => {
    const ownerEmail = uniqueEmail("owner", testInfo.project.name);
    const ownerId = await createMember(ownerEmail, "active");
    await updateIntro(ownerId, { firstName: "Test", lastName: "Member", headline: "Production Technician", location: "" });
    await saveCareerPreferences(ownerId, ["Manufacturing & Production"], ["Bulacan"]);

    const viewer = uniqueEmail("viewer", testInfo.project.name);
    await createMember(viewer, "active");
    await signIn(page, viewer);
    await page.goto(`/u/${await slugOf(ownerEmail)}`);

    await expect(page.getByRole("heading", { level: 1 })).toContainText("Test Member");
    await expect(page.getByText("Production Technician")).toBeVisible();
    await expect(page.getByRole("button", { name: "Edit intro" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Add / })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Career preferences" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Profile checklist" })).toHaveCount(0);
});

test("profiles still waiting for verification are hidden from other members", async ({ page }, testInfo) => {
    const pending = uniqueEmail("pending", testInfo.project.name);
    await createMember(pending, "pending");
    const viewer = uniqueEmail("viewer2", testInfo.project.name);
    await createMember(viewer, "active");
    await signIn(page, viewer);

    await page.goto(`/u/${await slugOf(pending)}`);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("profile images are only served to signed-in members", async ({ page, request }, testInfo) => {
    const email = uniqueEmail("files", testInfo.project.name);
    const ownerId = await createMember(email, "active");
    const upload = await saveImageUpload(new File([PNG], "me.png", { type: "image/png" }), ownerId, "photo");
    if (!upload.ok) throw new Error(upload.error);

    expect((await request.get(`/api/files/${upload.id}`)).status()).toBe(401);

    await signIn(page, email);
    const response = await page.request.get(`/api/files/${upload.id}`);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("image/png");
    expect((await page.request.get("/api/files/0123456789abcdef0123456789abcdef")).status()).toBe(404);
});
