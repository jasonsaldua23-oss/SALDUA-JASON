import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CalendarDays, ExternalLink, Megaphone } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import PageHeader from "@/components/layout/PageHeader";
import EventItem from "@/components/campus/EventItem";
import RichText from "@/components/feed/RichText";
import { dayLabel } from "@/lib/relative-time";
import { getViewerOrGuest } from "@/lib/viewer";
import { listCurrentAnnouncements, listPastEvents, listUpcomingEvents, myRsvps, rsvpCounts } from "@/models/campus.model";

export const metadata: Metadata = { title: "Events and announcements" };

export default async function EventsPage() {
    // guests see what career services posted for everyone; research reviewers see only their evaluation cases and settings
    const viewer = await getViewerOrGuest();
    if (viewer?.role === "reviewer") notFound();
    const reader = viewer?.role ?? "guest";
    const [upcoming, past, announcements] = await Promise.all([
        listUpcomingEvents(reader),
        listPastEvents(reader),
        listCurrentAnnouncements(reader),
    ]);
    // head counts and the viewer's own answers, for the RSVP buttons on upcoming events
    const upcomingIds = upcoming.map((event) => event.id);
    const [counts, mine] = await Promise.all([
        rsvpCounts(upcomingIds),
        viewer ? myRsvps(viewer.id, upcomingIds) : Promise.resolve(new Map()),
    ]);

    return (
        <>
        <PageHeader id="events-heading" title="Events" description="Job fairs, alumni talks and trainings from career services, with news and announcements beside them." />
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <section aria-labelledby="events-heading" className="min-w-0 overflow-hidden rounded-2xl border bg-card">
                {upcoming.length === 0 ? (
                    <EmptyState icon={CalendarDays} title="No upcoming events">Job fairs, alumni talks and trainings from career services will be listed here.</EmptyState>
                ) : (
                    <ul aria-label="Upcoming events" className="divide-y">
                        {upcoming.map((event) => (
                            <li key={event.id} className="p-4">
                                <EventItem event={event} full rsvp={{ mine: mine.get(event.id) ?? null, counts: counts.get(event.id)! }} />
                            </li>
                        ))}
                    </ul>
                )}
                {past.length > 0 && (
                    <details className="border-t p-4">
                        <summary className="cursor-pointer text-sm font-semibold">Past events ({past.length})</summary>
                        <ul className="mt-3 space-y-4">{past.map((event) => <li key={event.id}><EventItem event={event} /></li>)}</ul>
                    </details>
                )}
            </section>

            <section aria-labelledby="announcements-heading" className="h-fit rounded-2xl border bg-card">
                <h2 id="announcements-heading" className="border-b p-4 text-lg font-semibold">Announcements</h2>
                {announcements.length === 0 ? (
                    <EmptyState icon={Megaphone} title="No announcements" className="py-8">News from career services will appear here.</EmptyState>
                ) : (
                    <ul className="divide-y">
                        {announcements.map((item) => (
                            <li key={item.id} className="space-y-1 p-4">
                                <h3 className="font-semibold">{item.title}</h3>
                                <div className="text-sm"><RichText text={item.body} /></div>
                                <p className="text-xs text-muted-foreground">
                                    {dayLabel(item.createdAt)}
                                    {item.linkUrl && <> · <a href={item.linkUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline-offset-2 hover:underline">
                                        More details<ExternalLink className="ml-0.5 inline h-3 w-3" aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span></a></>}
                                </p>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </div>
        </>
    );
}
