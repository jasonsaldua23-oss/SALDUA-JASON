import { expect, test } from "@playwright/test";
import { scalar } from "@/lib/db";
import { createJob } from "@/models/job.model";
import { createPost } from "@/models/post.model";
import { setUserSkill } from "@/models/skill.model";
import { createEmployer, createMember, signIn, uniqueEmail, uniqueName } from "./helpers";

const skill = async (name: string) => (await scalar<number>("SELECT id FROM skills WHERE name = $1", [name]))!;

test("an employer posts a job, an alumna applies, and the employer moves her along", async ({ page, browser }, testInfo) => {
    const project = testInfo.project.name;
    const title = `CNC Operator ${Date.now().toString(36)}`;
    const employerEmail = uniqueEmail("employer", project), alumnaEmail = uniqueEmail("applicant", project);
    await createEmployer(employerEmail, "Bulacan Precision Works");
    const alumnaName = uniqueName("Applicant");
    const alumna = await createMember(alumnaEmail, "active", alumnaName);
    await setUserSkill(alumna, await skill("Machine operation"), 2);

    // the employer posts the job
    await signIn(page, employerEmail);
    await page.goto("/jobs/new");
    await expect(page.getByLabel("Organization")).toHaveValue("Bulacan Precision Works");
    await page.getByLabel("Job title").fill(title);
    await page.getByLabel("Description").fill("Run CNC lathes and milling machines on the day shift in Malolos.");
    await page.getByLabel("Career area").selectOption("Manufacturing & Production");
    await page.getByLabel("Region").selectOption("Bulacan");
    await page.getByLabel("Skill 1", { exact: true }).selectOption({ label: "Machine operation" });
    await page.getByRole("button", { name: "Add a skill" }).click();
    await page.getByLabel("Skill 2", { exact: true }).selectOption({ label: "Quality inspection" });
    await page.getByRole("button", { name: "Post job" }).click();
    await expect(page).toHaveURL(/\/jobs\/\d+$/);
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    const jobUrl = new URL(page.url()).pathname;

    // the alumna sees her match, and has to agree before her details are shared
    const alumnaContext = await browser.newContext();
    const alumnaPage = await alumnaContext.newPage();
    await signIn(alumnaPage, alumnaEmail);
    await alumnaPage.goto(jobUrl);
    await expect(alumnaPage.getByText("Why this match")).toBeVisible();
    await expect(alumnaPage.getByText("Matches 1 of 2 listed skills")).toBeVisible();
    await alumnaPage.getByRole("link", { name: "Apply", exact: true }).click();
    await expect(alumnaPage.getByRole("heading", { name: `Apply to ${title}` })).toBeVisible();
    await alumnaPage.getByLabel(/A note to Bulacan Precision Works/).fill("I can start next week.");
    await alumnaPage.getByRole("button", { name: "Send application" }).click();
    await expect(alumnaPage.getByText("Tick the box to agree")).toBeVisible();
    await alumnaPage.getByLabel(/I agree to share the details shown above/).check();
    await alumnaPage.getByRole("button", { name: "Send application" }).click();
    await expect(alumnaPage).toHaveURL(/\/applications\?applied=1$/);
    await expect(alumnaPage.getByRole("status")).toContainText("Application sent");
    await expect(alumnaPage.getByRole("link", { name: title })).toBeVisible();

    // the employer reviews and invites her to an interview
    await page.goto(`${jobUrl}/applicants`);
    const card = page.getByRole("article", { name: `${alumnaName.firstName} ${alumnaName.lastName}` });
    await expect(card).toContainText("I can start next week.");
    await card.getByLabel("Status").selectOption("interview");
    await card.getByLabel(/Message to the applicant/).fill("Monday 9 AM at the Malolos plant.");
    await card.getByRole("button", { name: "Update and notify" }).click();
    await expect(page.getByText(`Status set to Interview. ${alumnaName.firstName} was notified.`)).toBeVisible();

    // and she sees it
    await alumnaPage.goto("/applications");
    await expect(alumnaPage.getByText("Monday 9 AM at the Malolos plant.")).toBeVisible();
    await expect(alumnaPage.getByRole("list", { name: "Progress" }).getByText("Interview")).toHaveAttribute("aria-current", "step");
    await alumnaContext.close();
});

test("alumni waiting for verification cannot apply yet", async ({ page }, testInfo) => {
    const poster = await createMember(uniqueEmail("poster", testInfo.project.name), "active");
    const jobId = await createJob(poster, {
        orgName: "Northlink", title: "Electronics Technician", description: "Repair circuit boards that fail testing.", careerArea: "Electrical & Electronics",
        region: "Pampanga", location: "", workMode: "onsite", jobType: "full_time", minYears: 0, salary: "", closesOn: null,
        skills: [{ skillId: await skill("Circuit troubleshooting"), level: 2, essential: true }], credentials: [],
    });
    const email = uniqueEmail("waiting", testInfo.project.name);
    await createMember(email, "pending");
    await signIn(page, email);
    await page.goto(`/jobs/${jobId}`);
    await expect(page.getByRole("button", { name: "Apply" })).toBeDisabled();
    await page.goto(`/jobs/${jobId}/apply`);
    await expect(page.getByRole("heading", { name: "Applying opens after verification" })).toBeVisible();
});

test("search finds people, jobs and posts in one place", async ({ page }, testInfo) => {
    const word = `Zq${Date.now().toString(36)}`;
    const person = await createMember(uniqueEmail("findme", testInfo.project.name), "active", { firstName: "Findable", lastName: word });
    await createJob(person, {
        orgName: "MetroTech", title: `${word} Network Technician`, description: "Install structured cabling and switches.", careerArea: "Computing & IT",
        region: "Metro Manila", location: "", workMode: "onsite", jobType: "full_time", minYears: 0, salary: "", closesOn: null,
        skills: [{ skillId: await skill("Computer networking"), level: 2, essential: true }], credentials: [],
    });
    await createPost(person, { body: `Looking for study partners for ${word} review.`, imageFileId: null, linkUrl: "", repostOf: null });

    const email = uniqueEmail("searcher", testInfo.project.name);
    await createMember(email, "active");
    await signIn(page, email);
    await page.goto(`/search?q=${word}`);
    await expect(page.getByRole("region", { name: "People" }).getByRole("link", { name: `Findable ${word}` })).toBeVisible();
    await expect(page.getByRole("region", { name: "Jobs" }).getByRole("link", { name: `${word} Network Technician` })).toBeVisible();
    await expect(page.getByRole("region", { name: "Posts" })).toContainText(`Looking for study partners for ${word} review.`);

    await page.getByRole("navigation", { name: "Result type" }).getByRole("link", { name: "Jobs" }).click();
    await expect(page).toHaveURL(/type=jobs/);
    await expect(page.getByRole("region", { name: "People" })).toHaveCount(0);
});
