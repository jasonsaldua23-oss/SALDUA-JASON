import { expect, test, type Page } from "@playwright/test";
import { scalar } from "@/lib/db";
import { createJob } from "@/models/job.model";
import { setUserSkill } from "@/models/skill.model";
import { ADMIN, createEmployer, createMember, signIn, uniqueEmail, uniqueName } from "./helpers";

const skill = async (name: string) => (await scalar<number>("SELECT id FROM skills WHERE name = $1", [name]))!;
// the main navigation has exactly these sections, in this order (the sidebar's "More for you" list comes after)
const expectNav = async (page: Page, names: string[]) => {
    const links = page.getByRole("navigation", { name: "Main" }).getByRole("list").first().getByRole("link");
    await expect(links).toHaveCount(names.length);
    // a section with a badge reads e.g. "Notifications, 2 new"
    for (let i = 0; i < names.length; i++) await expect(links.nth(i)).toHaveAccessibleName(new RegExp(`^${names[i]}( ?, \\d+ new)?$`));
};

const notFoundFor = async (page: Page, paths: string[]) => {
    for (const path of paths) {
        const response = await page.goto(path);
        expect(response?.status(), `${path} should be hidden`).toBe(404);
    }
};

test("each role has its own navigation, starting page and private sections", async ({ page, browser }, testInfo) => {
    const project = testInfo.project.name;

    // graduate
    const alumniEmail = uniqueEmail("role-alumni", project);
    await createMember(alumniEmail, "active");
    await signIn(page, alumniEmail);
    await expect(page).toHaveURL(/\/feed$/);
    await expectNav(page, ["Community", "People", "Jobs", "My career", "Messages", "Notifications"]);
    // only employers post jobs
    await page.goto("/jobs");
    await expect(page.getByRole("link", { name: "Post a job" })).toHaveCount(0);
    await notFoundFor(page, ["/hiring", "/hiring/candidates", "/admin", "/jobs/new", "/jobs/posted"]);

    // employer
    const employerContext = await browser.newContext();
    const employer = await employerContext.newPage();
    const employerEmail = uniqueEmail("role-employer", project);
    await createEmployer(employerEmail, "Role Test Works");
    await signIn(employer, employerEmail);
    await expect(employer).toHaveURL(/\/hiring$/);
    await expect(employer.getByRole("heading", { level: 1, name: "Hiring" })).toBeVisible();
    await expectNav(employer, ["Community", "Hiring", "Candidates", "Messages", "Notifications"]);
    await notFoundFor(employer, ["/career", "/admin"]);
    await employerContext.close();

    // career services
    const adminContext = await browser.newContext();
    const admin = await adminContext.newPage();
    await signIn(admin, ADMIN.email);
    await expect(admin).toHaveURL(/\/admin$/);
    await expectNav(admin, ["Community", "Dashboard", "Jobs", "Messages", "Notifications"]);
    await notFoundFor(admin, ["/career", "/hiring", "/jobs/new"]);
    await adminContext.close();
});

test("a graduate opens up to opportunities, and an employer finds and invites them", async ({ page, browser }, testInfo) => {
    const project = testInfo.project.name;
    const employerEmail = uniqueEmail("inviter", project);
    const employerId = await createEmployer(employerEmail, "Invite Works");
    const title = `Welder ${Date.now().toString(36)}`;
    const welding = await skill("Welding (SMAW)");
    const jobId = await createJob(employerId, {
        orgName: "Invite Works", title, description: "Weld steel frames from drawings.", careerArea: "Manufacturing & Production", region: "Bulacan",
        location: "", workMode: "onsite", jobType: "full_time", minYears: 0, salary: "", closesOn: null,
        skills: [{ skillId: welding, level: 2, essential: true }], credentials: [],
    });

    const name = uniqueName("Welder");
    const gradEmail = uniqueEmail("open-grad", project);
    const grad = await createMember(gradEmail, "active", name);
    await setUserSkill(grad, welding, 2);

    // the graduate turns it on
    await signIn(page, gradEmail);
    await page.goto("/career");
    await page.getByRole("switch").click();
    await expect(page.getByRole("switch")).toHaveAttribute("aria-checked", "true");

    // the employer finds and invites them
    const employerContext = await browser.newContext();
    const employer = await employerContext.newPage();
    await signIn(employer, employerEmail);
    await employer.goto(`/hiring/candidates?job=${jobId}`);
    const card = employer.getByRole("article", { name: `${name.firstName} ${name.lastName}` });
    await expect(card).toContainText("% match");
    await expect(card.getByRole("list", { name: "Requirements" })).toContainText("Welding (SMAW)");
    await card.getByRole("button", { name: `Invite ${name.firstName} ${name.lastName} to apply` }).click();
    await expect(card.getByText("Invited")).toBeVisible();
    await employerContext.close();

    // and the graduate sees the invitation
    await page.goto("/career");
    const invites = page.getByRole("region", { name: "Employers invited you" });
    await expect(invites).toContainText(title);
    await expect(invites).toContainText("Invite Works");
});
