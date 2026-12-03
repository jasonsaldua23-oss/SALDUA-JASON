import { expect, test, type Page } from "@playwright/test";
import { createPost } from "@/models/post.model";
import { createMember, signIn, uniqueEmail, uniqueName } from "./helpers";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

const memberOnFeed = async (page: Page, label: string, project: string) => {
    const name = uniqueName(label);
    const email = uniqueEmail(label, project);
    const id = await createMember(email, "active", name);
    await signIn(page, email);
    await expect(page).toHaveURL(/\/feed$/);
    return { id, name: `${name.firstName} ${name.lastName}` };
}

const writePost = async (page: Page, text: string) => {
    await page.getByRole("button", { name: "Share an update" }).click();
    const dialog = page.getByRole("dialog", { name: "Share with the community" });
    await dialog.getByLabel("What would you like to share?").fill(text);
    return dialog;
}

test("members post text, a link and a photo, and see them in the feed", async ({ page }, testInfo) => {
    const me = await memberOnFeed(page, "Poster", testInfo.project.name);

    let dialog = await writePost(page, "");
    await dialog.getByRole("button", { name: "Post", exact: true }).click();
    await expect(dialog.getByText("Write something, or add a photo or a link.")).toBeVisible();

    await dialog.getByLabel("What would you like to share?").fill("Passed my TESDA NC II today!");
    await dialog.getByRole("button", { name: "Link" }).click();
    await dialog.getByLabel("Link").fill("https://www.tesda.gov.ph/results");
    await dialog.getByRole("button", { name: "Post", exact: true }).click();
    await expect(dialog).toBeHidden();

    const post = page.getByRole("article", { name: `Post by ${me.name}` }).first();
    await expect(post).toContainText("Passed my TESDA NC II today!");
    await expect(post).toContainText("tesda.gov.ph");

    dialog = await writePost(page, "Our capstone machine");
    await page.locator("#post-image").setInputFiles({ name: "machine.png", mimeType: "image/png", buffer: PNG });
    await expect(dialog.getByRole("img", { name: "Photo to share" })).toBeVisible();
    await dialog.getByRole("button", { name: "Post", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("article", { name: `Post by ${me.name}` }).filter({ hasText: "Our capstone machine" }).getByRole("img")).toBeVisible();
});

test("members react, comment, repost and delete", async ({ page }, testInfo) => {
    const authorName = uniqueName("Author");
    const authorId = await createMember(uniqueEmail("author", testInfo.project.name), "active", authorName);
    await createPost(authorId, { body: `Hiring OJT trainees ${authorName.lastName}`, imageFileId: null, linkUrl: "", repostOf: null });
    const me = await memberOnFeed(page, "Reactor", testInfo.project.name);

    const post = page.getByRole("article").filter({ hasText: `Hiring OJT trainees ${authorName.lastName}` }).first();
    await post.getByRole("button", { name: "Like" }).click();
    await expect(post.getByRole("button", { name: "Like" })).toHaveAttribute("aria-pressed", "true");
    await post.getByRole("button", { name: "Choose a reaction" }).click();
    await page.getByRole("menuitem", { name: "Congrats" }).click();
    await expect(post.getByRole("button", { name: "Congrats" })).toHaveAttribute("aria-pressed", "true");

    await post.getByRole("button", { name: "Comment" }).click();
    await post.getByLabel("Add a comment").fill("Interested! Sending my details.");
    await post.getByRole("button", { name: "Post", exact: true }).click();
    await expect(post).toContainText("Interested! Sending my details.");
    await expect(post.getByRole("button", { name: /Comment.*1 so far/ })).toBeVisible();

    await post.getByRole("button", { name: "Share", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Share this post" });
    await dialog.getByLabel("Add your thoughts (optional)").fill("Great opportunity for Machine Tech grads");
    await dialog.getByRole("button", { name: "Share", exact: true }).click();
    await expect(dialog).toBeHidden();
    const repost = page.getByRole("article", { name: `Post by ${me.name}` }).filter({ hasText: "shared this" }).first();
    await expect(repost).toContainText("Great opportunity for Machine Tech grads");
    await expect(repost).toContainText(`Hiring OJT trainees ${authorName.lastName}`);

    await repost.getByRole("button", { name: "More options for this post" }).click();
    await page.getByRole("menuitem", { name: "Delete post" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete post" }).click();
    await expect(page.getByRole("article", { name: `Post by ${me.name}` }).filter({ hasText: "Great opportunity for Machine Tech grads" })).toHaveCount(0);
});

test("members report a post to career services", async ({ page }, testInfo) => {
    const authorName = uniqueName("Spammer");
    const authorId = await createMember(uniqueEmail("spammer", testInfo.project.name), "active", authorName);
    await createPost(authorId, { body: `Earn 50k a day ${authorName.lastName}`, imageFileId: null, linkUrl: "", repostOf: null });
    await memberOnFeed(page, "Reporter", testInfo.project.name);

    const post = page.getByRole("article").filter({ hasText: `Earn 50k a day ${authorName.lastName}` }).first();
    await post.getByRole("button", { name: "More options for this post" }).click();
    await expect(page.getByRole("menuitem", { name: "Delete post" })).toHaveCount(0);
    await page.getByRole("menuitem", { name: "Report post" }).click();
    const dialog = page.getByRole("dialog", { name: "Report this post" });
    await dialog.getByLabel("Spam or scam").check();
    await dialog.getByRole("button", { name: "Send report" }).click();
    await expect(page.getByText("Thanks for telling us. Career services will review it.")).toBeVisible();
});

test("members waiting for verification can read but not post or react", async ({ page }, testInfo) => {
    const email = uniqueEmail("waiting", testInfo.project.name);
    await createMember(email, "pending");
    await signIn(page, email);
    await page.goto("/feed");
    await expect(page.getByRole("button", { name: "Share an update" })).toBeDisabled();
    await expect(page.getByText("You can post once career services verifies your account.")).toBeVisible();
});
