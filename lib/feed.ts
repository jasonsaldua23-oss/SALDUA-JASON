// Feed ranking: relevance plus recency.
//  - recency: a post loses about half its weight every two days
//  - relationship: your connections' posts, career services, your own program and batch rank higher
//  - engagement: reactions, comments and reposts help, with diminishing returns
import { getPosts, listFeedCandidates, type IFeedCandidate } from "@/models/post.model";

export type FeedViewer = { id: number, program?: string | null, gradYear?: number | null };

export const FEED_WINDOW_DAYS = 120;

export const feedScore = (post: IFeedCandidate, viewer: FeedViewer, connections: Set<number>, now = new Date()) => {
    const ageHours = Math.max(0, (now.getTime() - new Date(post.createdAt).getTime()) / 3_600_000);
    const recency = 100 * Math.pow(0.5, ageHours / 48);

    let affinity = 0;
    if (post.authorId === viewer.id) affinity += 10;
    if (connections.has(post.authorId)) affinity += 25;
    if (post.authorRole === "admin") affinity += 12;
    if (viewer.program && post.authorProgram === viewer.program) affinity += 8;
    if (viewer.gradYear && post.authorGradYear && Math.abs(post.authorGradYear - viewer.gradYear) <= 1) affinity += 6;

    const engagement = 8 * Math.log2(1 + post.reactionCount + 2 * post.commentCount + 2 * post.repostCount);
    return recency + affinity + engagement;
}

export const rankFeed = (candidates: IFeedCandidate[], viewer: FeedViewer, connections: Set<number>, now = new Date()) =>
    candidates
        .map((post) => ({ post, score: feedScore(post, viewer, connections, now) }))
        .sort((a, b) => b.score - a.score || b.post.createdAt.localeCompare(a.post.createdAt))
        .map(({ post }) => post.id);

export const getFeed = async (viewer: FeedViewer, connections: Set<number>, limit: number) => {
    const since = new Date(Date.now() - FEED_WINDOW_DAYS * 86_400_000).toISOString();
    const candidates = await listFeedCandidates(since);
    const ranked = rankFeed(candidates, viewer, connections);
    return { posts: await getPosts(ranked.slice(0, limit), viewer.id), hasMore: ranked.length > limit };
}
