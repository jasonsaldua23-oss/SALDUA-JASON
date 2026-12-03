import type { Metadata } from "next";
import Link from "next/link";
import NotFoundCard from "@/components/layout/NotFoundCard";
import { ArrowLeft, Newspaper } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import PostCard from "@/components/feed/PostCard";
import { Card } from "@/components/ui/card";
import { getViewer } from "@/lib/viewer";
import { getPosts, listPostIdsByAuthor } from "@/models/post.model";
import { findUserBySlug } from "@/models/user.model";
import { isCommunityRole } from "@/lib/constants";

export const metadata: Metadata = { title: "Activity" };

// everything a member has posted, newest first
export default async function ActivityPage({ params }: { params: { slug: string } }) {
    const viewer = await getViewer();
    if (!isCommunityRole(viewer.role)) return <NotFoundCard />;
    const user = await findUserBySlug(params.slug);
    const isActiveAdmin = viewer.role === "admin" && viewer.status === "active";
    if (!user || !isCommunityRole(user.role) || (user.status !== "active" && user.id !== viewer.id && !isActiveAdmin)) return <NotFoundCard />;
    const posts = await getPosts(await listPostIdsByAuthor(user.id, 50), viewer.id);

    return (
        <div className="mx-auto max-w-2xl space-y-3">
            <Link href={`/u/${user.slug}`} className="inline-flex items-center gap-1 px-4 text-sm font-medium text-primary underline-offset-2 hover:underline sm:px-0">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {user.firstName} {user.lastName}
            </Link>
            <h1 className="page-title">Posts by {user.firstName}</h1>
            {posts.length === 0
                ? <Card><EmptyState icon={Newspaper} title="No posts yet" /></Card>
                : posts.map((post) => <div key={post.id}><PostCard post={post} viewer={viewer} /></div>)}
        </div>
    );
}
