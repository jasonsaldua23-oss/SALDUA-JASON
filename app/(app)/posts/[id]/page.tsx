import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import NotFoundCard from "@/components/layout/NotFoundCard";
import { ArrowLeft } from "lucide-react";
import PostCard from "@/components/feed/PostCard";
import { isCommunityRole } from "@/lib/constants";
import { parsePositiveInt } from "@/lib/forms";
import { getViewerOrGuest } from "@/lib/viewer";
import { getPost } from "@/models/post.model";

export const metadata: Metadata = { title: "Post" };

// one post with its comments open (shared links and notifications lead here)
export default async function PostPage({ params }: { params: { id: string } }) {
    const viewer = await getViewerOrGuest();
    if (viewer && !isCommunityRole(viewer.role)) notFound();
    const id = parsePositiveInt(params.id);
    const post = id ? await getPost(id, viewer?.id ?? 0) : undefined;
    if (!post) return <NotFoundCard />;

    return (
        <div className="mx-auto max-w-2xl space-y-3">
            <Link href="/feed" className="inline-flex items-center gap-1 px-4 text-sm font-medium text-primary underline-offset-2 hover:underline sm:px-0">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to the feed
            </Link>
            <h1 className="sr-only">Post by {post.author.firstName} {post.author.lastName}</h1>
            <PostCard post={post} viewer={viewer} defaultOpenComments afterDelete="/feed" />
        </div>
    );
}
