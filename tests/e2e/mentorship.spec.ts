import { expect, test } from "@playwright/test";
import { isoToManilaInput } from "@/lib/time";
import { saveCareerPreferences } from "@/models/profile.model";
import { createMember, signIn, uniqueEmail, uniqueName } from "./helpers";

test("a graduate finds a mentor, the mentor accepts, and they plan a session", async ({ page, browser }, testInfo) => {
    const project = testInfo.project.name;
    const mentorName = uniqueName("Mentor"), menteeName = uniqueName("Mentee");
    const mentorEmail = uniqueEmail("mentor", project), menteeEmail = uniqueEmail("mentee", project);
    await createMember(mentorEmail, "active", mentorName);
    const mentee = await createMember(menteeEmail, "active", menteeName);
    await saveCareerPreferences(mentee, ["Computing & IT"], ["Bulacan"]);

    // the mentor opens up to mentoring
    await signIn(page, mentorEmail);
    await page.goto("/mentorship/settings");
    await page.getByLabel("Computing & IT").check();
    await page.getByLabel("When you are usually free").fill("Weekday evenings, online");
    await page.getByRole("button", { name: "Save mentor settings" }).click();
    await expect(page.getByText("Graduates looking for a mentor can now find you.")).toBeVisible();

    // the mentee finds and asks them
    const menteeContext = await browser.newContext();
    const menteePage = await menteeContext.newPage();
    await signIn(menteePage, menteeEmail);
    await menteePage.goto("/mentorship/find?topic=Computing+%26+IT");
    const card = menteePage.getByRole("listitem").filter({ hasText: `${mentorName.firstName} ${mentorName.lastName}` });
    await expect(card).toContainText("Helps with Computing & IT");
    await card.getByRole("link", { name: "Ask to be my mentor" }).click();
    await expect(menteePage.getByLabel("What would you like help with?")).toHaveValue("Computing & IT");
    await menteePage.getByLabel(`Message to ${mentorName.firstName}`).fill("Hi! I'm in IT support and would love advice on becoming a network administrator.");
    await menteePage.getByRole("button", { name: "Send request" }).click();
    await expect(menteePage).toHaveURL(/\/mentorship\/\d+$/);
    await expect(menteePage.getByText(`Waiting for ${mentorName.firstName} to reply.`)).toBeVisible();
    const mentorshipUrl = new URL(menteePage.url()).pathname;

    // the mentor accepts
    await page.goto("/mentorship");
    await expect(page.getByRole("region", { name: /Requests for you/ })).toContainText(`${menteeName.firstName} ${menteeName.lastName}`);
    await page.goto(mentorshipUrl);
    await page.getByLabel(`Note to ${menteeName.firstName}`).fill("Happy to help. Let's talk next week.");
    await page.getByRole("button", { name: "Accept" }).click();
    // the request form gives way to the active mentorship
    await expect(page.getByRole("main").getByText("Active", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Accept" })).toHaveCount(0);

    // the mentee proposes a session and the mentor confirms it
    await menteePage.reload();
    await expect(menteePage.getByText("Happy to help. Let's talk next week.")).toBeVisible();
    const tomorrow = isoToManilaInput(new Date(Date.now() + 86_400_000).toISOString()).slice(0, 11) + "19:00";
    await menteePage.getByLabel("Date and time (Philippine time)").fill(tomorrow);
    await menteePage.getByLabel("Meeting link or place").fill("https://meet.example.org/abc");
    await menteePage.getByRole("button", { name: "Propose session" }).click();
    await expect(menteePage.getByRole("list", { name: "Upcoming sessions" })).toContainText(`Waiting for ${mentorName.firstName} to confirm.`);

    await page.reload();
    await page.getByRole("list", { name: "Upcoming sessions" }).getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByRole("list", { name: "Upcoming sessions" })).toContainText("Confirmed");
    await expect(page.getByRole("link", { name: "Message", exact: true })).toBeVisible();
    await menteeContext.close();
});
