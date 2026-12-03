import type { Metadata } from "next";
import Link from "next/link";
import NotFoundCard from "@/components/layout/NotFoundCard";
import { ArrowLeft } from "lucide-react";
import AnnouncementForm from "@/components/admin/AnnouncementForm";
import { requireAdmin } from "@/lib/auth/guards";
import { parsePositiveInt } from "@/lib/forms";
import { getAnnouncement } from "@/models/campus.model";

export const metadata: Metadata = { title: "Announcement" };

// /admin/announcements/new, or /admin/announcements/<id> to edit
export default async function AnnouncementEditorPage({ params }: { params: { id: string } }) {
    await requireAdmin();
    const isNew = params.id === "new";
    const id = isNew ? null : parsePositiveInt(params.id);
    const announcement = id ? await getAnnouncement(id) : undefined;
    if (!isNew && !announcement) return <NotFoundCard />;

    return (
        <div className="space-y-3">
            <Link href="/admin/announcements" className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-2 hover:underline">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />Announcements
            </Link>
            <section aria-labelledby="editor-heading" className="rounded-2xl border bg-card p-5">
                <h1 id="editor-heading" className="mb-4 page-title">{isNew ? "New announcement" : "Edit announcement"}</h1>
                <AnnouncementForm id={announcement?.id ?? null} initial={{
                    title: announcement?.title ?? "", body: announcement?.body ?? "", audience: announcement?.audience ?? "all",
                    linkUrl: announcement?.linkUrl ?? "", showUntil: announcement?.showUntil ?? "",
                }} />
            </section>
        </div>
    );
}
