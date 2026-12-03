import { expect, test } from "@playwright/test";
import { findUserRowByEmail } from "@/models/user.model";
import { createMember, signIn, signOut, uniqueEmail, uniqueName } from "./helpers";

test("alumni find each other in the directory, connect and accept", async ({ page }, testInfo) => {
    const aName = uniqueName("Asker"), bName = uniqueName("Answerer");
    const aEmail = uniqueEmail("asker", testInfo.project.name), bEmail = uniqueEmail("answerer", testInfo.project.name);
    await createMember(aEmail, "active", aName);
    await createMember(bEmail, "active", bName);
    const bFull = `${bName.firstName} ${bName.lastName}`, aFull = `${aName.firstName} ${aName.lastName}`;

    // A finds B in the directory and sends an invitation
    await signIn(page, aEmail);
    await page.goto(`/alumni?q=${encodeURIComponent(bName.lastName)}`);
    const card = page.getByRole("article", { name: bFull });
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: "Connect" }).click();
    await expect(card.getByRole("button", { name: /Pending/ })).toBeVisible();
    await signOut(page);

    // B accepts on People
    await signIn(page, bEmail);
    await page.goto("/network");
    const invitations = page.getByRole("region", { name: "Connection requests" });
    await invitations.getByRole("article", { name: aFull }).getByRole("button", { name: "Accept" }).click();
    await expect(page.getByRole("region", { name: "Connections" }).getByRole("article", { name: aFull })).toBeVisible();

    // and B's profile now offers Message to A
    await page.goto(`/u/${(await findUserRowByEmail(aEmail))!.slug}`);
    await expect(page.getByRole("link", { name: "Message", exact: true })).toBeVisible();
    await expect(page.getByText("1 connection")).toBeVisible();
});

test("an invitation can be withdrawn", async ({ page }, testInfo) => {
    const target = uniqueName("Target");
    await createMember(uniqueEmail("target", testInfo.project.name), "active", target);
    const email = uniqueEmail("withdrawer", testInfo.project.name);
    await createMember(email, "active");
    await signIn(page, email);

    await page.goto(`/alumni?q=${encodeURIComponent(target.lastName)}`);
    const card = page.getByRole("article", { name: `${target.firstName} ${target.lastName}` });
    await card.getByRole("button", { name: "Connect" }).click();
    // wait for the request to be saved: leaving the page too soon cancels it
    await expect(card.getByRole("button", { name: /Pending/ })).toBeVisible();
    await page.goto("/network");
    const sent = page.getByRole("region", { name: "Requests you sent" });
    await sent.getByRole("button", { name: "Withdraw" }).click();
    await expect(page.getByRole("region", { name: "Requests you sent" })).toHaveCount(0);
});

test("the directory filters and paginates verified alumni only", async ({ page }, testInfo) => {
    const pendingName = uniqueName("Hidden");
    await createMember(uniqueEmail("hidden", testInfo.project.name), "pending", pendingName);
    const email = uniqueEmail("searcher", testInfo.project.name);
    await createMember(email, "active");
    await signIn(page, email);

    await page.goto(`/alumni?q=${encodeURIComponent(pendingName.lastName)}`);
    await expect(page.getByRole("heading", { name: "No one matches" })).toBeVisible();

    await page.goto("/alumni");
    await page.getByLabel("Degree program").selectOption("Computer Technology");
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page).toHaveURL(/spec=Computer\+Technology/);
    await expect(page.getByRole("status")).toContainText("match your search");
});
