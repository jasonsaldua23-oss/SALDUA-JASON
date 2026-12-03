import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Plus } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import { eventWhen } from "@/components/campus/EventItem";
import ActionButton from "@/components/forms/ActionButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { deleteEventAction } from "@/lib/actions/campus";
import { requireAdmin } from "@/lib/auth/guards";
import { nowIso } from "@/lib/time";
import { AUDIENCES, listAllEvents, rsvpCounts } from "@/models/campus.model";
import PageHeader from "@/components/layout/PageHeader";

export const metadata: Metadata = { title: "Events" };

export default async function AdminEventsPage({ searchParams }: { searchParams: { saved?: string } }) {
    await requireAdmin();
    const events = await listAllEvents();
    const now = nowIso();
    const counts = await rsvpCounts(events.map((event) => event.id));

    return (
        <>
        <PageHeader id="events-heading" title="Events"
            description="Job fairs, talks and other events, with who is going to each."
            actions={<Button asChild><Link href="/admin/events/new"><Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />New event</Link></Button>} />
        <section aria-labelledby="events-heading" className="overflow-hidden rounded-2xl border bg-card">
            {searchParams.saved && <p role="status" className="border-b bg-met/5 px-4 py-2 text-sm font-medium text-met">Event saved.</p>}
            {events.length === 0 ? (
                <EmptyState icon={CalendarDays} title="No events yet">Job fairs, alumni talks and trainings you add here show on the Events page and the home feed.</EmptyState>
            ) : (
                <ul className="divide-y">
                    {events.map((event) => (
                        <li key={event.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
                            <div className="min-w-0 flex-1">
                                <h2 className="font-semibold">{event.title}</h2>
                                <p className="text-sm text-muted-foreground">{eventWhen(event)} · {event.location}</p>
                                <p className="mt-1 flex flex-wrap items-center gap-2">
                                    <Badge variant="secondary" className="font-normal">{AUDIENCES[event.audience]}</Badge>
                                    {(event.endsAt ?? event.startsAt) < now && <Badge variant="outline" className="font-normal">Past</Badge>}
                                    <span className="tabular text-xs text-muted-foreground">
                                        {counts.get(event.id)!.going} going{event.capacity ? ` of ${event.capacity} places` : ""} · {counts.get(event.id)!.interested} interested
                                    </span>
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <Button asChild size="sm" variant="ghost"><Link href={`/admin/events/${event.id}/attendees`}>Attendees<span className="sr-only"> of {event.title}</span></Link></Button>
                                <Button asChild size="sm" variant="outline"><Link href={`/admin/events/${event.id}`}>Edit</Link></Button>
                                <ActionButton action={deleteEventAction.bind(null, event.id)} size="sm" variant="ghost" className="text-destructive"
                                    aria-label={`Remove ${event.title}`}>Remove</ActionButton>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </section>
        </>
    );
}
