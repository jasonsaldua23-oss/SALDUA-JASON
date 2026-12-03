import { all, one, pluck, run, scalar } from "@/lib/db";
import type { ReactionType, Role } from "@/lib/constants";
import { nowIso } from "@/lib/time";

export interface IPostAuthor {
    id: number,
    slug: string,
    firstName: string,
    lastName: string,
    role: Role,
    headline: string,
    photoFileId: string | null,
}

export interface IPostComment {
    id: number,
    body: string,
    createdAt: string,
    author: IPostAuthor,
}

export interface IPostCore {
    id: number,
    body: string,
    imageFileId: string | null,
    linkUrl: string,
    createdAt: string,
    author: IPostAuthor,
}

export interface IPost extends IPostCore {
    isRepost: boolean,
    original: IPostCore | null,
    reactions: Partial<Record<ReactionType, number>>,
    reactionTotal: number,
    myReaction: ReactionType | null,
    commentCount: number,
    repostCount: number,
    comments: IPostComment[],
}

const AUTHOR = `u.id AS a_id, u.slug AS a_slug, u.first_name AS a_first, u.last_name AS a_last, u.role AS a_role,
                COALESCE(pr.headline, '') AS a_headline, pr.photo_file_id AS a_photo`;

type AuthorRow = { a_id: number, a_slug: string, a_first: string, a_last: string, a_role: Role, a_headline: string, a_photo: string | null };
type CoreRow = AuthorRow & { id: number, body: string, image_file_id: string | null, link_url: string, created_at: string, repost_of: number | null, is_repost: number };

const toAuthor = (row: AuthorRow): IPostAuthor => ({
    id: row.a_id, slug: row.a_slug, firstName: row.a_first, lastName: row.a_last, role: row.a_role, headline: row.a_headline, photoFileId: row.a_photo,
});

const toCore = (row: CoreRow): IPostCore => ({
    id: row.id, body: row.body, imageFileId: row.image_file_id, linkUrl: row.link_url, createdAt: row.created_at, author: toAuthor(row),
});

const VISIBLE_POSTS = `
    SELECT p.id, p.body, p.image_file_id, p.link_url, p.created_at, p.repost_of, p.is_repost, ${AUTHOR}
    FROM posts p
    JOIN users u ON u.id = p.author_id
    LEFT JOIN profiles pr ON pr.user_id = u.id
    WHERE p.hidden_at IS NULL AND u.status = 'active'`;

// full posts in the order of `ids`, as the viewer sees them
export const getPosts = async (ids: number[], viewerId: number): Promise<IPost[]> => {
    if (ids.length === 0) return [];
    const rows = await all<CoreRow>(`${VISIBLE_POSTS} AND p.id = ANY($1::int[])`, [ids]);

    const originalIds = rows.map((row) => row.repost_of).filter((id): id is number => id !== null);
    const [originalRows, reactionRows, mineRows, repostRows, commentRows] = await Promise.all([
        originalIds.length ? all<CoreRow>(`${VISIBLE_POSTS} AND p.id = ANY($1::int[])`, [originalIds]) : Promise.resolve([]),
        all<{ post_id: number, type: ReactionType, n: number }>(
            "SELECT post_id, type, COUNT(*) AS n FROM reactions WHERE post_id = ANY($1::int[]) GROUP BY post_id, type",
            [ids],
        ),
        all<{ post_id: number, type: ReactionType }>(
            "SELECT post_id, type FROM reactions WHERE user_id = $1 AND post_id = ANY($2::int[])",
            [viewerId, ids],
        ),
        all<{ repost_of: number, n: number }>(
            "SELECT repost_of, COUNT(*) AS n FROM posts WHERE hidden_at IS NULL AND repost_of = ANY($1::int[]) GROUP BY repost_of",
            [ids],
        ),
        all<AuthorRow & { id: number, post_id: number, body: string, created_at: string }>(`
            SELECT c.id, c.post_id, c.body, c.created_at, ${AUTHOR}
            FROM comments c JOIN users u ON u.id = c.author_id LEFT JOIN profiles pr ON pr.user_id = u.id
            WHERE c.hidden_at IS NULL AND u.status = 'active' AND c.post_id = ANY($1::int[])
            ORDER BY c.created_at, c.id
        `, [ids]),
    ]);

    const originals = new Map(originalRows.map((row) => [row.id, toCore(row)]));
    const mine = new Map(mineRows.map((row) => [row.post_id, row.type]));
    const repostCounts = new Map(repostRows.map((row) => [row.repost_of, row.n]));

    const byId = new Map(rows.map((row) => {
        const reactions: Partial<Record<ReactionType, number>> = {};
        for (const r of reactionRows) if (r.post_id === row.id) reactions[r.type] = r.n;
        const comments = commentRows.filter((c) => c.post_id === row.id)
            .map((c) => ({ id: c.id, body: c.body, createdAt: c.created_at, author: toAuthor(c) }));
        const post: IPost = {
            ...toCore(row),
            isRepost: !!row.is_repost,
            original: row.repost_of !== null ? originals.get(row.repost_of) ?? null : null,
            reactions,
            reactionTotal: Object.values(reactions).reduce((sum, n) => sum + (n ?? 0), 0),
            myReaction: mine.get(row.id) ?? null,
            commentCount: comments.length,
            repostCount: repostCounts.get(row.id) ?? 0,
            comments,
        };
        return [row.id, post];
    }));
    return ids.map((id) => byId.get(id)).filter((post): post is IPost => !!post);
}

export const getPost = async (id: number, viewerId: number) => (await getPosts([id], viewerId))[0];

export interface IFeedCandidate {
    id: number,
    authorId: number,
    authorRole: Role,
    authorProgram: string | null,
    authorGradYear: number | null,
    createdAt: string,
    reactionCount: number,
    commentCount: number,
    repostCount: number,
}

export const listFeedCandidates = (sinceIso: string, limit = 500) =>
    all<IFeedCandidate>(`
        SELECT p.id, p.author_id AS "authorId", u.role AS "authorRole", pr.program AS "authorProgram", pr.grad_year AS "authorGradYear",
               p.created_at AS "createdAt",
               (SELECT COUNT(*) FROM reactions r WHERE r.post_id = p.id) AS "reactionCount",
               (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id AND c.hidden_at IS NULL) AS "commentCount",
               (SELECT COUNT(*) FROM posts rp WHERE rp.repost_of = p.id AND rp.hidden_at IS NULL) AS "repostCount"
        FROM posts p
        JOIN users u ON u.id = p.author_id
        LEFT JOIN profiles pr ON pr.user_id = u.id
        WHERE p.hidden_at IS NULL AND u.status = 'active' AND p.created_at > $1
        ORDER BY p.created_at DESC
        LIMIT $2
    `, [sinceIso, limit]);

export const listPostIdsByAuthor = (authorId: number, limit = 20) =>
    pluck<number>("SELECT id FROM posts WHERE author_id = $1 AND hidden_at IS NULL ORDER BY created_at DESC, id DESC LIMIT $2", [authorId, limit]);

export const createPost = async (authorId: number, post: { body: string, imageFileId: string | null, linkUrl: string, repostOf: number | null }) =>
    (await scalar<number>(`
        INSERT INTO posts (author_id, body, image_file_id, link_url, repost_of, is_repost)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id
    `, [authorId, post.body, post.imageFileId, post.linkUrl, post.repostOf, post.repostOf ? 1 : 0]))!;

export const findPostRow = (id: number) =>
    one<{ id: number, author_id: number, image_file_id: string | null, repost_of: number | null, hidden_at: string | null }>(
        "SELECT id, author_id, image_file_id, repost_of, hidden_at FROM posts WHERE id = $1",
        [id],
    );

export const deletePost = async (id: number) => {
    const row = await findPostRow(id);
    await run("DELETE FROM posts WHERE id = $1", [id]);
    return row?.image_file_id ?? null;
}

export const setReaction = async (postId: number, userId: number, type: ReactionType | null) => {
    if (type === null) {
        await run("DELETE FROM reactions WHERE post_id = $1 AND user_id = $2", [postId, userId]);
        return;
    }
    await run(`
        INSERT INTO reactions (post_id, user_id, type, created_at) VALUES ($1, $2, $3, $4)
        ON CONFLICT(post_id, user_id) DO UPDATE SET type = excluded.type, created_at = excluded.created_at
    `, [postId, userId, type, nowIso()]);
}

export const getReaction = (postId: number, userId: number) =>
    scalar<ReactionType>("SELECT type FROM reactions WHERE post_id = $1 AND user_id = $2", [postId, userId]);

export const addComment = async (postId: number, authorId: number, body: string) =>
    (await scalar<number>("INSERT INTO comments (post_id, author_id, body) VALUES ($1, $2, $3) RETURNING id", [postId, authorId, body]))!;

export const findComment = (id: number) =>
    one<{ id: number, post_id: number, author_id: number, post_author_id: number }>(`
        SELECT c.id, c.post_id, c.author_id, p.author_id AS post_author_id FROM comments c JOIN posts p ON p.id = c.post_id WHERE c.id = $1
    `, [id]);

export const deleteComment = async (id: number) => {
    await run("DELETE FROM comments WHERE id = $1", [id]);
}

export type ReportTarget = "post" | "comment" | "job" | "user" | "message";

export const saveReport = async (reporterId: number, targetType: ReportTarget, targetId: number, reason: string, details: string) => {
    const result = await run(`
        INSERT INTO reports (reporter_id, target_type, target_id, reason, details)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (reporter_id, target_type, target_id) DO NOTHING
    `, [reporterId, targetType, targetId, reason, details]);
    return result.changes > 0 ? "saved" as const : "duplicate" as const;
}
