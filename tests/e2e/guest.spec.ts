import { expect, test, type Page } from "@playwright/test";
import { scalar } from "@/lib/db";
import { createJob } from "@/models/job.model";
import { createPost } from "@/models/post.model";
import { PASSWORD, createEmployer, createMember, enterSignInCode, signIn, uniqueEmail } from "./helpers";

const skill = async (name: string) => (await scalar<number>("SELECT id FROM skills WHERE name = $1", [name]))!;

// an open job and a post from a verified employer, for guests to find
const somethingToSee = async (project: string) => {
    const word = `Gx${Date.now().toString(36)}`;
    const employer = await createEmployer(uniqueEmail("guestjobs", project), "Bulacan Riverside Hospital");
    const jobId = await createJob(employer, {
        orgName: "Bulacan Riverside Hospital", title: `${word} Staff Nurse`, description: "Care for adult patients on the medical ward.",
        careerArea: "Healthcare & Nursing", region: "Bulacan", location: "Malolos, Bulacan", workMode: "onsite", jobType: "full_time", minYears: 0,
        salary: "", closesOn: null, skills: [{ skillId: await skill("Patient assessment"), level: 2, essential: true }], credentials: [],
    });
    await createPost(employer, { body: `${word}: we are hiring nurses this month.`, imageFileId: null, linkUrl: "", repostOf: null });
    return { word, jobId };
}

const prompt = (page: Page) => page.getByRole("dialog", { name: "Join Skillbridge to continue" });

const expectPrompt = async (page: Page, reason: string) => {
    await expect(prompt(page)).toBeVisible();
    await expect(prompt(page)).toContainText(reason);
    await prompt(page).getByRole("button", { name: "Keep looking around" }).click();
    await expect(prompt(page)).toHaveCount(0);
}

test("guests can look around the feed, jobs and events without an account", async ({ page }, testInfo) => {
    const { word, jobId } = await somethingToSee(testInfo.project.name);

    await page.goto("/");
    await page.getByRole("link", { name: "Look around first" }).click();
    await expect(page).toHaveURL(/\/feed$/);
    await expect(page.getByText("You are previewing Skillbridge.")).toBeVisible();
    await expect(page.getByRole("article").filter({ hasText: `${word}: we are hiring nurses this month.` })).toBeVisible();

    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Jobs" }).click();
    await expect(page).toHaveURL(/\/jobs$/);
    await page.getByRole("link", { name: `${word} Staff Nurse` }).click();
    await expect(page).toHaveURL(new RegExp(`/jobs/${jobId}$`));
    await expect(page.getByRole("heading", { name: "How well do you match?" })).toBeVisible();

    await page.goto("/events");
    await expect(page.getByRole("heading", { name: "Events", level: 1 })).toBeVisible();

    // members' pages still need an account
    await page.goto("/network");
    await expect(page).toHaveURL(/\/login\?next=%2Fnetwork$/);
    await page.goto(`/jobs/${jobId}/apply`);
    await expect(page).toHaveURL(new RegExp(`/login\\?next=%2Fjobs%2F${jobId}%2Fapply$`));
});

test("anything a guest tries to do asks them to join or sign in first", async ({ page }, testInfo) => {
    const { word, jobId } = await somethingToSee(testInfo.project.name);

    await page.goto("/feed");
    const post = page.getByRole("article").filter({ hasText: `${word}: we are hiring nurses this month.` });
    await post.getByRole("button", { name: "Like" }).click();
    await expectPrompt(page, "react to posts");
    await post.getByRole("button", { name: "Choose a reaction" }).click();
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expectPrompt(page, "react to posts");
    await page.getByRole("button", { name: "Share an update" }).click();
    await expectPrompt(page, "share updates");

    // comments can be read, not written
    await post.getByRole("button", { name: "Comment" }).click();
    await post.getByRole("button", { name: "Sign in to comment" }).click();
    await expectPrompt(page, "join the conversation");

    // profiles and people are for members
    await post.getByRole("link", { name: "Hiring Manager" }).first().click();
    await expectPrompt(page, "see graduates' profiles");
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "People" }).click();
    await expectPrompt(page, "find and connect with graduates");
    await expect(page).toHaveURL(/\/feed$/);

    // a job: save asks to sign in; apply asks too, and signing in leads straight back to applying
    await page.goto(`/jobs/${jobId}`);
    await page.getByRole("button", { name: "Save" }).click();
    await expectPrompt(page, "save jobs for later");
    await page.getByRole("link", { name: "Apply" }).click();
    await expect(prompt(page)).toContainText("apply for this job");
    await prompt(page).getByRole("link", { name: "Sign in" }).click();
    await expect(page).toHaveURL(new RegExp(`/login\\?next=%2Fjobs%2F${jobId}%2Fapply$`));

    const email = uniqueEmail("guestapply", testInfo.project.name);
    await createMember(email, "active");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await enterSignInCode(page, email);
    await expect(page).toHaveURL(new RegExp(`/jobs/${jobId}/apply$`));
});

test("members do not see the guest preview", async ({ page }, testInfo) => {
    const email = uniqueEmail("notguest", testInfo.project.name);
    await createMember(email, "active");
    await signIn(page, email);
    await page.goto("/jobs");
    await expect(page.getByText("You are previewing Skillbridge.")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Open your account menu" })).toBeVisible();
});
