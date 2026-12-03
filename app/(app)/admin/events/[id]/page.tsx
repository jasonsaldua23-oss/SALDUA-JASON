import type { Metadata } from "next";
import Link from "next/link";
import NotFoundCard from "@/components/layout/NotFoundCard";
import { ArrowLeft } from "lucide-react";
import EventForm from "@/components/admin/EventForm";
import { requireAdmin } from "@/lib/auth/guards";
import { parsePositiveInt } from "@/lib/forms";
import { isoToManilaInput } from "@/lib/time";
import { getEvent } from "@/models/campus.model";

export const metadata: Metadata = { title: "Event" };

// /admin/events/new, or /admin/events/<id> to edit
export default async function EventEditorPage({ params }: { params: { id: string } }) {
    await requireAdmin();
    const isNew = params.id === "new";
    const id = isNew ? null : parsePositiveInt(params.id);
    const event = id ? await getEvent(id) : undefined;
    if (!isNew && !event) return <NotFoundCard />;

    return (
        <div className="space-y-3">
            <Link href="/admin/events" className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-2 hover:underline">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />Events
            </Link>
            <section aria-labelledby="editor-heading" className="rounded-2xl border bg-card p-5">
                <h1 id="editor-heading" className="mb-4 page-title">{isNew ? "New event" : "Edit event"}</h1>
                <EventForm id={event?.id ?? null} initial={{
                    title: event?.title ?? "", description: event?.description ?? "",
                    startsAt: event ? isoToManilaInput(event.startsAt) : "", endsAt: event?.endsAt ? isoToManilaInput(event.endsAt) : "",
                    location: event?.location ?? "", linkUrl: event?.linkUrl ?? "", audience: event?.audience ?? "all",
                    capacity: event?.capacity ? String(event.capacity) : "",
                }} />
            </section>
        </div>
    );
}
