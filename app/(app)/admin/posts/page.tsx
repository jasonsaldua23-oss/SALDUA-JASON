import type { Metadata } from "next";
import Link from "next/link";
import { Newspaper } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import ModerationFilters from "@/components/admin/ModerationFilters";
import Pager from "@/components/admin/Pager";
import ActionButton from "@/components/forms/ActionButton";
import { Badge } from "@/components/ui/badge";
import { setPostHiddenAction } from "@/lib/actions/admin";
import { requireAdmin } from "@/lib/auth/guards";
import { parsePage } from "@/lib/forms";
import { dayLabel } from "@/lib/relative-time";
import { ADMIN_PAGE_SIZE, listPostsForModeration } from "@/models/admin.model";
import PageHeader from "@/components/layout/PageHeader";

export const metadata: Metadata = { title: "Posts" };

export default async function AdminPostsPage({ searchParams }: { searchParams: { q?: string, show?: string, page?: string } }) {
    await requireAdmin();
    const show = (["hidden", "reported"] as const).find((s) => s === searchParams.show) ?? "all";
    const q = searchParams.q?.trim().slice(0, 100) || undefined;
    const page = parsePage(searchParams.page);
    const rows = await listPostsForModeration({ q, show, page });
    const posts = rows.slice(0, ADMIN_PAGE_SIZE);

    return (
        <>
        <PageHeader id="posts-heading" title="Posts" description="Everything shared in the community. Hide a post that breaks the community rules; you can show it again later." />
        <section aria-labelledby="posts-heading" className="overflow-hidden rounded-2xl border bg-card">
            <div className="space-y-3 border-b p-4">
                <ModerationFilters q={q} show={show} label="Words in the post" />
            </div>
            {posts.length === 0 ? <EmptyState icon={Newspaper} title="No posts here">Try another filter.</EmptyState> : (
                <ul className="divide-y">
                    {posts.map((post) => (
                        <li key={post.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
                            <div className="min-w-0 flex-1">
                                <p className="line-clamp-3 whitespace-pre-line text-sm">{post.body || <span className="italic text-muted-foreground">(image or link only)</span>}</p>
                                <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                                    <Link href={`/u/${post.authorSlug}`} className="font-medium text-foreground underline-offset-2 hover:underline">{post.authorName}</Link>
                                    · {dayLabel(post.createdAt)} · <Link href={`/posts/${post.id}`} className="underline-offset-2 hover:underline">Open</Link>
                                    {post.hiddenAt && <Badge variant="destructive" className="font-normal">Hidden</Badge>}
                                    {post.reports > 0 && <Badge variant="secondary" className="font-normal">{post.reports} open report{post.reports === 1 ? "" : "s"}</Badge>}
                                </p>
                            </div>
                            <ActionButton action={setPostHiddenAction.bind(null, post.id, !post.hiddenAt)} size="sm" variant={post.hiddenAt ? "outline" : "ghost"}
                                className={post.hiddenAt ? "" : "text-destructive"} aria-label={`${post.hiddenAt ? "Show" : "Hide"} post by ${post.authorName}`}>
                                {post.hiddenAt ? "Show again" : "Hide"}
                            </ActionButton>
                        </li>
                    ))}
                </ul>
            )}
            <Pager page={page} hasMore={rows.length > ADMIN_PAGE_SIZE} base={{ ...(q ? { q } : {}), ...(show !== "all" ? { show } : {}) }} path="/admin/posts" />
        </section>
        </>
    );
}

