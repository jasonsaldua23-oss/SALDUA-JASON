import { describe, expect, it } from "vitest";
import { all, run } from "@/lib/db";
import { feedScore, rankFeed } from "@/lib/feed";
import { notifyUser } from "@/lib/notify";
import { addComment, createPost, getPost, getPosts, saveReport, setReaction, type IFeedCandidate } from "@/models/post.model";
import { makeAlumni } from "./helpers";

const candidate = (overrides: Partial<IFeedCandidate>): IFeedCandidate => ({
    id: 1, authorId: 99, authorRole: "alumni", authorProgram: null, authorGradYear: null,
    createdAt: new Date().toISOString(), reactionCount: 0, commentCount: 0, repostCount: 0, ...overrides,
});

const notificationsFor = (userId: number) =>
    all<{ type: string, actor_id: number }>("SELECT type, actor_id FROM notifications WHERE user_id = $1", [userId]);

describe("feed ranking", () => {
    const now = new Date("2026-10-24T12:00:00Z");
    const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();

    it("prefers newer posts when nothing else differs", () => {
        const viewer = { id: 1 };
        expect(feedScore(candidate({ createdAt: hoursAgo(1) }), viewer, new Set(), now))
            .toBeGreaterThan(feedScore(candidate({ createdAt: hoursAgo(48) }), viewer, new Set(), now));
    });

    it("lifts connections, career services and your own program above a slightly newer stranger", () => {
        const viewer = { id: 1, program: "Machine Technology", gradYear: 2023 };
        const ranked = rankFeed([
            candidate({ id: 1, authorId: 50, createdAt: hoursAgo(1) }),
            candidate({ id: 2, authorId: 7, createdAt: hoursAgo(6) }),
            candidate({ id: 3, authorId: 60, authorRole: "admin", createdAt: hoursAgo(6) }),
            candidate({ id: 4, authorId: 70, authorProgram: "Machine Technology", authorGradYear: 2023, createdAt: hoursAgo(6) }),
        ], viewer, new Set([7]), now);
        expect(ranked[0]).toBe(2);
        expect(ranked.indexOf(1)).toBe(3);
    });

    it("gives engagement diminishing returns", () => {
        const viewer = { id: 1 };
        const quiet = feedScore(candidate({}), viewer, new Set(), now);
        const busy = feedScore(candidate({ reactionCount: 10, commentCount: 5 }), viewer, new Set(), now);
        const viral = feedScore(candidate({ reactionCount: 100, commentCount: 50 }), viewer, new Set(), now);
        expect(busy).toBeGreaterThan(quiet);
        expect(viral - busy).toBeLessThan(busy - quiet + 30);
    });
});

describe("posts", () => {
    it("counts reactions by type, remembers the viewer's own and keeps one per person", async () => {
        const author = await makeAlumni(), a = await makeAlumni(), b = await makeAlumni();
        const postId = await createPost(author, { body: "Hello", imageFileId: null, linkUrl: "", repostOf: null });
        await setReaction(postId, a, "like");
        await setReaction(postId, a, "congrats");
        await setReaction(postId, b, "congrats");

        const post = (await getPost(postId, a))!;
        expect(post.reactions).toEqual({ congrats: 2 });
        expect(post.reactionTotal).toBe(2);
        expect(post.myReaction).toBe("congrats");
        await setReaction(postId, a, null);
        expect((await getPost(postId, a))!.myReaction).toBeNull();
    });

    it("shows a repost with its original, and notes when the original is gone", async () => {
        const author = await makeAlumni(), sharer = await makeAlumni();
        const original = await createPost(author, { body: "Original", imageFileId: null, linkUrl: "", repostOf: null });
        const repost = await createPost(sharer, { body: "Worth reading", imageFileId: null, linkUrl: "", repostOf: original });

        expect((await getPost(repost, sharer))!.original?.body).toBe("Original");
        expect((await getPost(original, sharer))!.repostCount).toBe(1);
        await run("DELETE FROM posts WHERE id = $1", [original]);
        expect(await getPost(repost, sharer)).toMatchObject({ isRepost: true, original: null });
    });

    it("hides posts that career services hid, and posts by suspended members", async () => {
        const author = await makeAlumni(), suspended = await makeAlumni(), viewer = await makeAlumni();
        const hidden = await createPost(author, { body: "Hidden", imageFileId: null, linkUrl: "", repostOf: null });
        const fromSuspended = await createPost(suspended, { body: "Spam", imageFileId: null, linkUrl: "", repostOf: null });
        const visible = await createPost(author, { body: "Fine", imageFileId: null, linkUrl: "", repostOf: null });
        await run("UPDATE posts SET hidden_at = '2026-01-01T00:00:00.000Z' WHERE id = $1", [hidden]);
        await run("UPDATE users SET status = 'suspended' WHERE id = $1", [suspended]);

        expect((await getPosts([hidden, fromSuspended, visible], viewer)).map((post) => post.id)).toEqual([visible]);
    });

    it("lists comments oldest first", async () => {
        const author = await makeAlumni(), commenter = await makeAlumni();
        const postId = await createPost(author, { body: "Question?", imageFileId: null, linkUrl: "", repostOf: null });
        await addComment(postId, commenter, "First");
        await addComment(postId, author, "Second");
        expect((await getPost(postId, author))!.comments.map((comment) => comment.body)).toEqual(["First", "Second"]);
    });

    it("takes one report per person per item", async () => {
        const reporter = await makeAlumni();
        expect(await saveReport(reporter, "post", 123, "Spam or scam", "")).toBe("saved");
        expect(await saveReport(reporter, "post", 123, "Something else", "again")).toBe("duplicate");
    });
});

describe("notifications", () => {
    it("never notifies people about their own actions, and does not repeat unread ones", async () => {
        const owner = await makeAlumni(), fan = await makeAlumni();
        await notifyUser(owner, { type: "reaction", actorId: owner, entityType: "post", entityId: 1 });
        await notifyUser(owner, { type: "reaction", actorId: fan, entityType: "post", entityId: 1 });
        await notifyUser(owner, { type: "reaction", actorId: fan, entityType: "post", entityId: 1 });
        expect(await notificationsFor(owner)).toEqual([{ type: "reaction", actor_id: fan }]);
    });
});
