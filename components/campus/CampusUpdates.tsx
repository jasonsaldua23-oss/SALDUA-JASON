import Link from "next/link";
import { CalendarDays, ExternalLink, Megaphone } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import { timeAgo } from "@/lib/relative-time";
import { listCurrentAnnouncements, listUpcomingEvents, type Reader } from "@/models/campus.model";
import EventItem from "./EventItem";

// the feed's right-hand panel: current announcements, then the next events
const CampusUpdates = async ({ role }: { role: Reader }) => {
    const [announcements, events] = await Promise.all([listCurrentAnnouncements(role, 3), listUpcomingEvents(role, 3)]);
    return (
        <section aria-labelledby="updates-heading" className="space-y-4 rounded-2xl border bg-card p-5">
            <h2 id="updates-heading" className="text-base font-semibold">From career services</h2>
            <div className="space-y-5">
                {announcements.length === 0 && events.length === 0 && (
                    <EmptyState icon={CalendarDays} title="Nothing posted yet" className="py-6">
                        Announcements and events from career services will appear here.
                    </EmptyState>
                )}
                {announcements.length > 0 && (
                    <ul aria-label="Announcements" className="space-y-3">
                        {announcements.map((item) => (
                            <li key={item.id} className="text-sm">
                                <p className="flex items-start gap-1.5 font-semibold leading-snug"><Megaphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />{item.title}</p>
                                <p className="line-clamp-3 whitespace-pre-line text-xs text-muted-foreground">{item.body}</p>
                                <p className="text-[11px] text-muted-foreground">{timeAgo(item.createdAt)}
                                    {item.linkUrl && <> · <a href={item.linkUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline-offset-2 hover:underline">
                                        More<ExternalLink className="ml-0.5 inline h-2.5 w-2.5" aria-hidden="true" /><span className="sr-only"> about {item.title} (opens in a new tab)</span></a></>}
                                </p>
                            </li>
                        ))}
                    </ul>
                )}
                {events.length > 0 && (
                    <div className="space-y-3 border-t border-border pt-4">
                        <h3 className="text-sm font-semibold">Upcoming events</h3>
                        <ul aria-label="Upcoming events" className="space-y-3">
                            {events.map((event) => <li key={event.id}><EventItem event={event} /></li>)}
                        </ul>
                    </div>
                )}
                <Link href="/events" className="block text-sm font-semibold text-primary underline-offset-2 hover:underline">See all events and announcements</Link>
            </div>
        </section>
    );
}

export default CampusUpdates;
