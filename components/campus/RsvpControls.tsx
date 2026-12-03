"use client";
import { CalendarPlus, Check, Star } from "lucide-react";
import ActionButton from "@/components/forms/ActionButton";
import { setRsvpAction } from "@/lib/actions/campus";
import type { RsvpCounts, RsvpStatus } from "@/models/campus.model";

// "Going" and "Interested" (pressing the chosen one again takes it back), the head count, and "Add to calendar".
// For guests the buttons open the "Join Skillbridge" prompt; the calendar file works for everyone.
const RsvpControls = ({ eventId, title, mine, counts, capacity }: {
    eventId: number, title: string, mine: RsvpStatus | null, counts: RsvpCounts, capacity: number | null,
}) => {
    const left = capacity ? Math.max(0, capacity - counts.going) : null;
    const full = left === 0 && mine !== "going";
    return (
        <div className="mt-3 space-y-2" data-guest-reason="say you are coming to events">
            <div className="flex flex-wrap items-center gap-2">
                <ActionButton action={setRsvpAction.bind(null, eventId, mine === "going" ? "none" : "going")} size="sm"
                    variant={mine === "going" ? "default" : "outline"} aria-pressed={mine === "going"} disabled={full} pendingText="Saving…"
                    aria-label={`${mine === "going" ? "You are going to" : "Going to"} ${title}`}>
                    <Check className="mr-1 h-4 w-4" aria-hidden="true" />{full ? "Full" : "Going"}
                </ActionButton>
                <ActionButton action={setRsvpAction.bind(null, eventId, mine === "interested" ? "none" : "interested")} size="sm"
                    variant={mine === "interested" ? "secondary" : "ghost"} aria-pressed={mine === "interested"} pendingText="Saving…"
                    aria-label={`${mine === "interested" ? "You are interested in" : "Interested in"} ${title}`}>
                    <Star className="mr-1 h-4 w-4" aria-hidden="true" />Interested
                </ActionButton>
                <a href={`/api/events/${eventId}/ics`} download data-guest-ok
                    className="inline-flex h-9 items-center gap-1 rounded-md px-3 text-sm font-medium text-primary underline-offset-2 hover:underline">
                    <CalendarPlus className="h-4 w-4" aria-hidden="true" />Add to calendar
                </a>
            </div>
            <p className="tabular text-xs text-muted-foreground">
                {counts.going} going · {counts.interested} interested
                {left !== null && ` · ${left === 0 ? "no places left" : `${left} place${left === 1 ? "" : "s"} left`}`}
            </p>
        </div>
    );
}

export default RsvpControls;
