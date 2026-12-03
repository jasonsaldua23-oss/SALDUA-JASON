import { ExternalLink, MapPin } from "lucide-react";
import RichText from "@/components/feed/RichText";
import type { IEvent, RsvpCounts, RsvpStatus } from "@/models/campus.model";
import RsvpControls from "./RsvpControls";

const day = (iso: string, options: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleString("en-PH", { ...options, timeZone: "Asia/Manila" });

// "Sat, Nov 7 · 9:00 AM – 12:00 PM", or across days with both dates
export const eventWhen = (event: Pick<IEvent, "startsAt" | "endsAt">) => {
    const start = day(event.startsAt, { weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
    if (!event.endsAt) return start;
    const sameDay = day(event.startsAt, { dateStyle: "short" }) === day(event.endsAt, { dateStyle: "short" });
    return `${start} – ${day(event.endsAt, sameDay ? { hour: "numeric", minute: "2-digit" } : { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`;
}

// a calendar-style date tile, the title, when and where, and optionally the full description and RSVP buttons
const EventItem = ({ event, full = false, rsvp }: {
    event: IEvent, full?: boolean, rsvp?: { mine: RsvpStatus | null, counts: RsvpCounts },
}) => (
    <article id={`event-${event.id}`} aria-label={event.title} className="flex scroll-mt-24 gap-3">
        <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-lg bg-secondary leading-none text-secondary-foreground" aria-hidden="true">
            <span className="text-[10px] font-semibold uppercase">{day(event.startsAt, { month: "short" })}</span>
            <span className="text-lg font-bold">{day(event.startsAt, { day: "numeric" })}</span>
        </div>
        <div className="min-w-0 flex-1">
            <h3 className="font-semibold leading-snug">{event.title}</h3>
            <p className="text-xs text-muted-foreground">{eventWhen(event)}</p>
            <p className="flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />{event.location}</p>
            {full && <div className="mt-2 text-sm"><RichText text={event.description} /></div>}
            {event.linkUrl && (
                <a href={event.linkUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-2 hover:underline">
                    Details and registration<ExternalLink className="h-3 w-3" aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span>
                </a>
            )}
            {rsvp && <RsvpControls eventId={event.id} title={event.title} mine={rsvp.mine} counts={rsvp.counts} capacity={event.capacity} />}
        </div>
    </article>
);

export default EventItem;
