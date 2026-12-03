import { expect, test } from "@playwright/test";
import { notifyUser } from "@/lib/notify";
import { sendRequest } from "@/models/connection.model";
import { createMember, signIn, uniqueEmail, uniqueName } from "./helpers";

test("connected alumni message each other, and replies arrive without reloading", async ({ page, browser }, testInfo) => {
    const aName = uniqueName("Sender"), bName = uniqueName("Replier");
    const aEmail = uniqueEmail("sender", testInfo.project.name), bEmail = uniqueEmail("replier", testInfo.project.name);
    const a = await createMember(aEmail, "active", aName);
    const b = await createMember(bEmail, "active", bName);
    await sendRequest(a, b);
    await sendRequest(b, a);

    // A starts the conversation
    await signIn(page, aEmail);
    await page.goto(`/messaging/new?to=${b}`);
    await page.getByLabel(`Write a message to ${bName.firstName}`).fill("Hi! Are you going to the alumni talk?");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/messaging\/\d+$/);
    await expect(page.getByRole("log")).toContainText("Hi! Are you going to the alumni talk?");

    // B sees it as unread, opens it and replies
    const otherContext = await browser.newContext();
    const pageB = await otherContext.newPage();
    await signIn(pageB, bEmail);
    await expect(pageB.getByRole("link", { name: /Messages.*1 new/ })).toBeVisible();
    await pageB.goto("/messaging");
    await pageB.getByRole("link", { name: new RegExp(`${aName.firstName} ${aName.lastName}`) }).click();
    await expect(pageB.getByRole("log")).toContainText("Hi! Are you going to the alumni talk?");
    await pageB.getByLabel(`Write a message to ${aName.firstName}`).fill("Yes, see you there!");
    await pageB.getByRole("button", { name: "Send" }).click();
    await expect(pageB.getByRole("log")).toContainText("Yes, see you there!");

    // A's open chat updates by itself
    await expect(page.getByRole("log")).toContainText("Yes, see you there!", { timeout: 15_000 });
    await otherContext.close();
});

test("strangers cannot message each other", async ({ page }, testInfo) => {
    const stranger = await createMember(uniqueEmail("stranger", testInfo.project.name), "active", uniqueName("Stranger"));
    const email = uniqueEmail("nosy", testInfo.project.name);
    await createMember(email, "active");
    await signIn(page, email);
    await page.goto(`/messaging/new?to=${stranger}`);
    await expect(page.getByRole("heading", { name: /You cannot message/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Send" })).toHaveCount(0);
});

test("notifications show what happened and clear the badge once seen", async ({ page }, testInfo) => {
    const fanName = uniqueName("Fan");
    const fan = await createMember(uniqueEmail("fan", testInfo.project.name), "active", fanName);
    const email = uniqueEmail("notified", testInfo.project.name);
    const me = await createMember(email, "active");
    await notifyUser(me, { type: "connection_request", actorId: fan, entityType: "user", entityId: fan });

    await signIn(page, email);
    await expect(page.getByRole("link", { name: /Notifications.*1 new/ })).toBeVisible();
    await page.getByRole("link", { name: /Notifications/ }).first().click();
    await expect(page.getByText(`${fanName.firstName} ${fanName.lastName} wants to connect with you.`)).toBeVisible();
    await expect(page.getByRole("link", { name: /Notifications.*1 new/ })).toHaveCount(0);
});
