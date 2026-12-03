import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, Clock, Newspaper, PenLine } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import UserAvatar from "@/components/UserAvatar";
import CampusUpdates from "@/components/campus/CampusUpdates";
import PostCard from "@/components/feed/PostCard";
import PostComposer from "@/components/feed/PostComposer";
import RoleSidePanel from "@/components/feed/RoleSidePanel";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ROLE_LABELS, isCommunityRole } from "@/lib/constants";
import { getFeed } from "@/lib/feed";
import { parsePositiveInt } from "@/lib/forms";
import { getViewerOrGuest } from "@/lib/viewer";
import { listConnectionIds } from "@/models/connection.model";

export const metadata: Metadata = { title: "Community" };

const PAGE_SIZE = 20;

// what a guest sees in place of the composer and the member card: the same shapes, asking them to join
const GuestComposer = () => (
    <div className="flex items-center gap-3 rounded-2xl border bg-card p-4">
        <UserAvatar firstName="" lastName="" photoUrl={null} className="h-11 w-11" />
        <button type="button" data-guest-reason="share updates with fellow graduates"
            className="flex h-11 flex-1 items-center gap-2 rounded-full border px-4 text-left text-sm text-muted-foreground transition-colors hover:bg-accent">
            <PenLine className="h-4 w-4" aria-hidden="true" />Share an update
        </button>
    </div>
);

const GuestCard = () => (
    <div className="rounded-2xl border bg-card p-5">
        <h2 className="font-semibold">Join the community</h2>
        <p className="mt-1 text-sm text-muted-foreground">Create a free account to post, comment, apply for jobs, and see how well each job matches you.</p>
        <div className="mt-4 grid gap-2">
            <Button asChild><Link href="/signup">Create an account</Link></Button>
            <Button asChild variant="outline"><Link href="/login?next=%2Ffeed">Sign in</Link></Button>
        </div>
    </div>
);

export default async function FeedPage({ searchParams }: { searchParams: { show?: string } }) {
    const viewer = await getViewerOrGuest();
    if (viewer && !isCommunityRole(viewer.role)) notFound();
    const limit = Math.min(200, Math.max(PAGE_SIZE, parsePositiveInt(searchParams.show) ?? PAGE_SIZE));
    // guests get the general ranking (recency, career services, engagement) without anything personal
    const connectionIds = viewer ? await listConnectionIds(viewer.id) : [];
    const { posts, hasMore } = await getFeed(viewer ?? { id: 0 }, new Set(connectionIds), limit);

    return (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] xl:gap-8">
            <section aria-label="Feed" className="min-w-0 space-y-4">
                <header className="pb-1">
                    <h1 className="page-title">Community</h1>
                    <p className="mt-1 max-w-xl text-sm text-muted-foreground">Updates, questions and job leads from graduates of every program, and from the employers who hire them.</p>
                </header>
                {viewer
                    ? <PostComposer author={{ firstName: viewer.firstName, lastName: viewer.lastName, photoUrl: viewer.photoUrl }} canPost={viewer.status === "active"} />
                    : <GuestComposer />}
                {posts.length === 0 ? (
                    <Card>
                        <EmptyState icon={Newspaper} title="No posts yet">
                            Be the first to share an update, a job lead or a question for fellow graduates.
                        </EmptyState>
                    </Card>
                ) : (
                    // the key sits on a plain element: keys on server components are not kept when the list re-orders
                    // (e.g. after a comment raises a post), which would reset the open comments
                    posts.map((post) => <div key={post.id}><PostCard post={post} viewer={viewer} /></div>)
                )}
                {hasMore && (
                    <div className="flex justify-center py-2">
                        <Button asChild variant="outline">
                            <Link href={`/feed?show=${limit + PAGE_SIZE}`} scroll={false}>Show more posts</Link>
                        </Button>
                    </div>
                )}
            </section>

            <aside aria-label="For you" className="hidden space-y-4 lg:block">
                {viewer ? <>
                <div className="flex items-center gap-3 rounded-2xl border bg-card p-4">
                    <UserAvatar firstName={viewer.firstName} lastName={viewer.lastName} photoUrl={viewer.photoUrl} className="h-12 w-12" />
                    <div className="min-w-0">
                        <Link href={`/u/${viewer.slug}`} className="block truncate font-semibold underline-offset-2 hover:underline">{viewer.firstName} {viewer.lastName}</Link>
                        <p className="line-clamp-2 text-xs text-muted-foreground">{viewer.headline || ROLE_LABELS[viewer.role]}</p>
                        {viewer.status === "active" ? (
                            <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-met">
                                <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" /> Verified
                            </p>
                        ) : (
                            <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-unknown">
                                <Clock className="h-3.5 w-3.5" aria-hidden="true" /> Waiting for verification
                            </p>
                        )}
                    </div>
                </div>
                <RoleSidePanel viewer={viewer} />
                </> : <GuestCard />}
                <CampusUpdates role={viewer?.role ?? "guest"} />
            </aside>
        </div>
    );
}
