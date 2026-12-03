import type { Metadata } from "next";
import Link from "next/link";
import NotFoundCard from "@/components/layout/NotFoundCard";
import { ArrowLeft, Download, Users } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import { eventWhen } from "@/components/campus/EventItem";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth/guards";
import { ROLE_LABELS } from "@/lib/constants";
import { parsePositiveInt } from "@/lib/forms";
import { dayLabel } from "@/lib/relative-time";
import { getEvent, listAttendees } from "@/models/campus.model";

export const metadata: Metadata = { title: "Attendees" };

// who said they are going to an event, or interested, for career services
export default async function AttendeesPage({ params }: { params: { id: string } }) {
    await requireAdmin();
    const id = parsePositiveInt(params.id);
    const event = id ? await getEvent(id) : undefined;
    if (!event) return <NotFoundCard />;
    const attendees = await listAttendees(event.id);
    const going = attendees.filter((a) => a.status === "going").length;

    return (
        <div className="space-y-3">
            <Link href="/admin/events" className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-2 hover:underline">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />Events
            </Link>
            <section aria-labelledby="attendees-heading" className="rounded-2xl border bg-card">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b p-4">
                    <div className="min-w-0">
                        <h1 id="attendees-heading" className="text-lg font-semibold">{event.title}</h1>
                        <p className="text-sm text-muted-foreground">{eventWhen(event)} · {event.location}</p>
                        <p className="tabular mt-1 text-sm">
                            <strong>{going}</strong> going{event.capacity ? ` of ${event.capacity} places` : ""} · <strong>{attendees.length - going}</strong> interested
                        </p>
                    </div>
                    <Button asChild variant="outline" size="sm">
                        <a href={`/api/admin/events/${event.id}/attendees.csv`} download><Download className="mr-1.5 h-4 w-4" aria-hidden="true" />Download CSV</a>
                    </Button>
                </div>
                {attendees.length === 0 ? <EmptyState icon={Users} title="Nobody yet">Members who say they are going or interested are listed here.</EmptyState> : (
                    <ul className="divide-y">
                        {attendees.map((a) => (
                            <li key={a.userId} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                                <div className="min-w-0">
                                    <p className="font-medium">{a.firstName} {a.lastName}</p>
                                    <p className="truncate text-xs text-muted-foreground">
                                        {a.email} · {ROLE_LABELS[a.role]}{a.program ? ` · ${a.program}${a.gradYear ? ` ${a.gradYear}` : ""}` : ""}{a.orgName ? ` · ${a.orgName}` : ""}
                                    </p>
                                </div>
                                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                                    <Badge variant={a.status === "going" ? "default" : "secondary"} className="font-normal">{a.status === "going" ? "Going" : "Interested"}</Badge>
                                    {dayLabel(a.respondedAt)}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
}
