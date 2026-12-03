import { expect, test } from "@playwright/test";
import { scalar } from "@/lib/db";
import { createJob } from "@/models/job.model";
import { setUserSkill } from "@/models/skill.model";
import { createMember, signIn, uniqueEmail } from "./helpers";

const skill = async (name: string) => (await scalar<number>("SELECT id FROM skills WHERE name = $1", [name]))!;

test("an alumna turns a skill gap into a plan and finishes a step", async ({ page }, testInfo) => {
    const poster = await createMember(uniqueEmail("planposter", testInfo.project.name), "active");
    const title = `PLC Technician ${Date.now().toString(36)}`;
    const plc = await skill("PLC programming");
    const pm = await skill("Preventive maintenance");
    const jobId = await createJob(poster, {
        orgName: "Bulacan Agro Foods", title, description: "Keep the packing line running: PLC fault finding and preventive maintenance.",
        careerArea: "Maintenance & Facilities", region: "Bulacan", location: "", workMode: "onsite", jobType: "full_time", minYears: 0, salary: "", closesOn: null,
        skills: [{ skillId: plc, level: 2, essential: true }, { skillId: pm, level: 2, essential: true }],
        credentials: [],
    });
    const email = uniqueEmail("planner", testInfo.project.name);
    const me = await createMember(email, "active");
    await setUserSkill(me, pm, 2);
    await setUserSkill(me, plc, 1);

    await signIn(page, email);
    await page.goto(`/jobs/${jobId}`);
    await page.getByRole("link", { name: "See your skill gap" }).click();
    await expect(page.getByRole("heading", { level: 1, name: `${title} · Bulacan Agro Foods` })).toBeVisible();
    const gaps = page.getByRole("region", { name: "What to work on, most important first" });
    await expect(gaps.getByRole("listitem")).toHaveCount(1);
    await expect(gaps).toContainText("PLC programming");
    await expect(gaps).toContainText("Basic, needs Working");
    await expect(gaps).toContainText("PLC programming fundamentals");

    await page.getByLabel("Hours you can study each week").fill("4");
    await page.getByRole("button", { name: "Make a development plan" }).click();
    await expect(page).toHaveURL(/\/plans\/\d+$/);
    await expect(page.getByRole("heading", { level: 1, name: `${title} · Bulacan Agro Foods` })).toBeVisible();
    // half of the 32-hour course at 4 hours a week
    await expect(page.getByText(/About 4 weeks, target/)).toBeVisible();

    await page.getByRole("button", { name: "Mark done: PLC programming" }).click();
    await expect(page.getByText("1 of 1 done")).toBeVisible();
    await page.getByRole("button", { name: "Add to my profile: PLC programming" }).click();
    await expect(page.getByText("In your profile")).toBeVisible();

    // the job now matches fully
    await page.goto(`/jobs/${jobId}`);
    await expect(page.getByText("Matches 2 of 2 listed skills")).toBeVisible();
    await page.goto("/plans");
    await expect(page.getByRole("link", { name: `${title} · Bulacan Agro Foods` })).toBeVisible();
});
