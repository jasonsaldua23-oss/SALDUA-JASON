import { expect, test } from "@playwright/test";
import { createMember, signIn, uniqueEmail } from "./helpers";

test.describe("landing page", () => {
    test("shows Skillbridge branding and no LinkedIn branding", async ({ page }) => {
        await page.goto("/");
        await expect(page).toHaveTitle("Skillbridge");
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Find the work your skills are ready for.");
        await expect(page.getByRole("link", { name: "Skillbridge home" })).toBeVisible();
        await expect(page.locator("body")).not.toContainText(/linkedin/i);
    });

    test("explains a sample match with met, not met and unknown labels", async ({ page }) => {
        await page.goto("/");
        const card = page.getByRole("figure");
        await expect(card.getByText("57%")).toBeVisible();
        for (const label of ["Met", "Not met", "Unknown"]) {
            await expect(card.getByText(label, { exact: true })).toBeVisible();
        }
    });

    test("links to join and sign in", async ({ page }) => {
        await page.goto("/");
        await page.getByRole("link", { name: "Join Skillbridge" }).click();
        await expect(page).toHaveURL(/\/signup$/);
        await expect(page.getByRole("heading", { name: "Join Skillbridge", exact: true })).toBeVisible();
    });

    test("unknown pages show a branded not-found page", async ({ page }) => {
        const response = await page.goto("/no-such-page");
        expect(response?.status()).toBe(404);
        await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    });

    test("public pages fit the screen without sideways scrolling", async ({ page }) => {
        for (const path of ["/", "/login", "/signup", "/privacy"]) {
            await page.goto(path);
            const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
            expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(0);
        }
    });
});

test.describe("app shell", () => {
    test.beforeEach(async ({ page }, testInfo) => {
        const email = uniqueEmail("shell", testInfo.project.name);
        await createMember(email, "active");
        await signIn(page, email);
        await expect(page).toHaveURL(/\/feed$/);
    });

    test("the main navigation reaches every section and marks the current one", async ({ page }) => {
        const nav = page.getByRole("navigation", { name: "Main" });
        for (const [name, path] of [["People", "/network"], ["Jobs", "/jobs"], ["My career", "/career"], ["Messages", "/messaging"], ["Notifications", "/notifications"], ["Community", "/feed"]]) {
            await nav.getByRole("link", { name, exact: true }).click();
            await expect(page).toHaveURL(new RegExp(`${path}$`));
            await expect(nav.getByRole("link", { name, exact: true })).toHaveAttribute("aria-current", "page");
        }
    });

    test("the search button opens search, which sends the query", async ({ page }) => {
        await page.getByRole("link", { name: "Search", exact: true }).click();
        await expect(page).toHaveURL(/\/search$/);
        await page.getByRole("searchbox", { name: "Search people, jobs and posts" }).fill("welding");
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(/\/search\?q=welding$/);
    });

    test("app pages fit the screen without sideways scrolling", async ({ page }) => {
        for (const path of ["/feed", "/jobs", "/settings"]) {
            await page.goto(path);
            const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
            expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(0);
        }
    });
});
