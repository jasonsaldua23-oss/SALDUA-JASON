import Link from "next/link";
import { ExternalLink, Image as ImageIcon, Share2 } from "lucide-react";
import UserAvatar from "@/components/UserAvatar";
import { fileUrl } from "@/lib/files";
import { fullDateTime, timeAgo } from "@/lib/relative-time";
import { firstUrl, getLinkPreview } from "@/lib/link-preview";
import type { IPost, IPostAuthor, IPostCore } from "@/models/post.model";
import PostInteractions, { type CommentView } from "./PostInteractions";
import PostMenu from "./PostMenu";
import RichText from "./RichText";

type Viewer = { id: number, role: string, status: string, firstName: string, lastName: string, photoUrl: string | null };

const nameOf = (author: IPostAuthor) => `${author.firstName} ${author.lastName}`;
const headlineOf = (author: IPostAuthor) => author.headline || (author.role === "admin" ? "Career services" : author.role === "employer" ? "Employer" : "Graduate");

const AuthorLine = ({ author, createdAt, small = false, guest = false }: { author: IPostAuthor, createdAt: string, small?: boolean, guest?: boolean }) => (
    <div className="flex min-w-0 items-center gap-3">
        <Link href={`/u/${author.slug}`} tabIndex={-1} aria-hidden="true">
            <UserAvatar firstName={author.firstName} lastName={author.lastName} photoUrl={guest ? null : fileUrl(author.photoFileId)} className={small ? "h-9 w-9" : "h-11 w-11 text-sm"} />
        </Link>
        <div className="min-w-0">
            <p className="flex min-w-0 items-baseline gap-2">
                <Link href={`/u/${author.slug}`} className="truncate font-semibold underline-offset-2 hover:underline">{nameOf(author)}</Link>
                <time dateTime={createdAt} title={fullDateTime(createdAt)} className="shrink-0 text-xs text-muted-foreground">{timeAgo(createdAt)}</time>
            </p>
            <p className="truncate text-xs text-muted-foreground">{headlineOf(author)}</p>
        </div>
    </div>
);

const hostOf = (url: string) => {
    try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
}

// Text, image and link of a post (also used for the original inside a repost). A shared link shows the page's
// title and description once the server has read them (lib/link-preview.ts); nothing is loaded from that site here.
const PostContent = async ({ post, guest = false }: { post: IPostCore, guest?: boolean }) => {
    const link = post.linkUrl || firstUrl(post.body);
    const preview = link ? await getLinkPreview(link) : undefined;
    const card = preview?.status === "ok" ? preview : undefined;
    return (
    <>
        {post.body && <RichText text={post.body} className="px-5 pb-3 text-sm leading-relaxed sm:text-[0.9375rem]" />}
        {link && (post.linkUrl || card) && (
            <a href={link} target="_blank" rel="noopener noreferrer nofollow ugc"
                className="mx-5 mb-3 flex items-start gap-3 rounded-2xl bg-muted px-4 py-3 hover:bg-secondary">
                <ExternalLink className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                <span className="min-w-0">
                    {card ? (
                        <>
                            <span className="block truncate text-xs font-medium text-muted-foreground">{card.siteName || hostOf(link)}</span>
                            {card.title && <span className="line-clamp-2 block text-sm font-semibold">{card.title}</span>}
                            {card.description && <span className="line-clamp-2 block text-xs text-muted-foreground">{card.description}</span>}
                        </>
                    ) : (
                        <>
                            <span className="block truncate text-sm font-semibold">{hostOf(link)}</span>
                            <span className="block truncate text-xs text-muted-foreground">{link}</span>
                        </>
                    )}
                    <span className="sr-only"> (opens in a new tab)</span>
                </span>
            </a>
        )}
        {post.imageFileId && (
            guest ? (
                <button type="button" data-guest-reason="see photos shared by members"
                    className="mx-5 mb-3 flex w-[calc(100%-2.5rem)] flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed bg-muted/60 px-5 py-8 text-center text-sm text-muted-foreground hover:bg-muted">
                    <ImageIcon className="h-6 w-6 text-primary" aria-hidden="true" />
                    <span className="font-medium text-foreground">Photo shared in this post</span>
                    <span className="text-xs">Sign in to see photos shared by members.</span>
                </button>
            ) : (
                <div className="relative mx-5 mb-3 overflow-hidden rounded-2xl bg-muted">
                    {/* a plain lazy image: uploads are served as they are, and the width and height keep its space while it loads */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={fileUrl(post.imageFileId)!} alt={post.body ? `Photo shared with: ${post.body.slice(0, 80)}` : "Photo shared in this post"}
                        width={1200} height={900} loading="lazy" decoding="async" className="h-auto max-h-[36rem] w-full object-contain" />
                </div>
            )
        )}
    </>
    );
}

// a guest stands in for the viewer on the preview pages: they can read posts and comments, and every action asks them to sign in
const GUEST: Viewer = { id: 0, role: "guest", status: "guest", firstName: "", lastName: "", photoUrl: null };

const PostCard = ({ post, viewer: member, defaultOpenComments = false, afterDelete }: {
    post: IPost,
    viewer: Viewer | null,      // null: a guest
    defaultOpenComments?: boolean,
    afterDelete?: string,
}) => {
    const guest = member === null;
    const viewer = member ?? GUEST;
    const shown = post.isRepost && post.original ? post.original : post;
    const plainRepost = post.isRepost && !post.body;
    const comments: CommentView[] = post.comments.map((comment) => ({
        id: comment.id, body: comment.body, timeAgo: timeAgo(comment.createdAt), fullTime: fullDateTime(comment.createdAt),
        author: {
            id: comment.author.id, slug: comment.author.slug, name: nameOf(comment.author), firstName: comment.author.firstName,
            lastName: comment.author.lastName, headline: comment.author.headline, photoUrl: guest ? null : fileUrl(comment.author.photoFileId),
        },
    }));

    return (
        <article aria-label={`Post by ${nameOf(post.author)}`} className="overflow-hidden rounded-2xl border bg-card">
            {post.isRepost && (
                <p className="flex items-center gap-1.5 px-5 pt-3 text-xs text-muted-foreground">
                    <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <Link href={`/u/${post.author.slug}`} className="font-semibold text-foreground underline-offset-2 hover:underline">{nameOf(post.author)}</Link> shared this
                </p>
            )}
            <div className="flex items-start justify-between gap-2 px-5 pb-2 pt-4">
                {plainRepost && post.original
                    ? <AuthorLine author={post.original.author} createdAt={post.original.createdAt} guest={guest} />
                    : <AuthorLine author={post.author} createdAt={post.createdAt} guest={guest} />}
                <PostMenu postId={post.id} canDelete={post.author.id === viewer.id || viewer.role === "admin"} canReport={post.author.id !== viewer.id} afterDelete={afterDelete} />
            </div>

            {post.isRepost && !plainRepost && <RichText text={post.body} className="px-5 pb-3 text-sm leading-relaxed sm:text-[0.9375rem]" />}
            {post.isRepost && !post.original && (
                <p className="mx-5 mb-3 rounded-2xl border border-dashed px-3 py-4 text-center text-sm text-muted-foreground">This post is no longer available.</p>
            )}
            {post.isRepost && post.original && !plainRepost ? (
                <div className="mx-5 mb-3 overflow-hidden rounded-2xl border">
                    <div className="px-5 py-3"><AuthorLine author={post.original.author} createdAt={post.original.createdAt} small guest={guest} /></div>
                    <PostContent post={post.original} guest={guest} />
                </div>
            ) : (!post.isRepost || post.original) && <PostContent post={shown} guest={guest} />}

            <PostInteractions
                postId={post.id}
                postAuthorId={post.author.id}
                myReaction={post.myReaction}
                reactions={post.reactions}
                repostCount={post.repostCount}
                canInteract={guest || viewer.status === "active"}
                guest={guest}
                viewer={{ id: viewer.id, role: viewer.role, firstName: viewer.firstName, lastName: viewer.lastName, photoUrl: viewer.photoUrl }}
                comments={comments}
                defaultOpen={defaultOpenComments}
                repostOriginal={post.isRepost && !post.original ? null : { authorName: nameOf(shown.author), snippet: shown.body.slice(0, 200) }}
            />
        </article>
    );
}

export default PostCard;
