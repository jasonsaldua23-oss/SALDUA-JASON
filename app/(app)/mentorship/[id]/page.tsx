import type { Metadata } from "next";
import Link from "next/link";
import NotFoundCard from "@/components/layout/NotFoundCard";
import { ArrowLeft, CalendarClock, MapPin, MessageSquareText, Video } from "lucide-react";
import ActionButton from "@/components/forms/ActionButton";
import RespondMentorshipForm from "@/components/mentorship/RespondMentorshipForm";
import SessionForm from "@/components/mentorship/SessionForm";
import PersonCard from "@/components/network/PersonCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cancelMentorshipRequestAction, endMentorshipAction, setSessionStatusAction } from "@/lib/actions/mentorship";
import { MENTORSHIP_STATUSES, SESSION_MODES, SESSION_STATUSES } from "@/lib/constants";
import { parsePositiveInt } from "@/lib/forms";
import { fullDateTime, timeAgo } from "@/lib/relative-time";
import { isoToManilaInput, nowIso } from "@/lib/time";
import { getViewer } from "@/lib/viewer";
import { getMentorship, listSessions } from "@/models/mentorship.model";

export const metadata: Metadata = { title: "Mentorship" };

export default async function MentorshipDetailPage({ params }: { params: { id: string } }) {
    const viewer = await getViewer();
    const id = parsePositiveInt(params.id);
    const mentorship = id ? await getMentorship(id) : undefined;
    if (!mentorship || viewer.role !== "alumni" || (mentorship.menteeId !== viewer.id && mentorship.mentorId !== viewer.id)) return <NotFoundCard />;

    const iAmMentor = mentorship.mentorId === viewer.id;
    const other = iAmMentor ? mentorship.mentee : mentorship.mentor;
    const sessions = await listSessions(mentorship.id);
    const now = nowIso();
    const upcoming = sessions.filter((s) => (s.status === "proposed" || s.status === "confirmed") && s.scheduledAt >= now);
    const earlier = sessions.filter((s) => !upcoming.includes(s));
    const active = mentorship.status === "accepted";

    const sessionCard = (session: typeof sessions[number]) => {
        const started = session.scheduledAt <= now;
        const mine = session.proposedBy === viewer.id;
        return (
            <li key={session.id} className="space-y-2 py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="flex items-center gap-1.5 font-medium"><CalendarClock className="h-4 w-4 text-primary" aria-hidden="true" />{fullDateTime(session.scheduledAt)}
                        <span className="font-normal text-muted-foreground">· {session.durationMinutes} min</span></p>
                    <Badge variant={session.status === "confirmed" ? "default" : "secondary"}>{SESSION_STATUSES[session.status]}</Badge>
                </div>
                <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    {session.mode === "online" ? <Video className="h-4 w-4" aria-hidden="true" /> : <MapPin className="h-4 w-4" aria-hidden="true" />}
                    {SESSION_MODES[session.mode]}
                    {session.location && (session.mode === "online"
                        ? <> · <a href={session.location} target="_blank" rel="noopener noreferrer" className="text-primary underline-offset-2 hover:underline">Meeting link<span className="sr-only"> (opens in a new tab)</span></a></>
                        : <> · {session.location}</>)}
                </p>
                {session.agenda && <p className="whitespace-pre-line text-sm">{session.agenda}</p>}
                {active && (
                    <div className="flex flex-wrap gap-2">
                        {session.status === "proposed" && !mine && (
                            <ActionButton action={setSessionStatusAction.bind(null, session.id, "confirmed")} size="sm">Confirm</ActionButton>
                        )}
                        {session.status === "proposed" && mine && <p className="text-xs text-muted-foreground">Waiting for {other.firstName} to confirm.</p>}
                        {session.status === "confirmed" && started && (
                            <ActionButton action={setSessionStatusAction.bind(null, session.id, "done")} size="sm" variant="outline">Mark as done</ActionButton>
                        )}
                        {(session.status === "proposed" || session.status === "confirmed") && (
                            <ActionButton action={setSessionStatusAction.bind(null, session.id, "cancelled")} size="sm" variant="ghost">Cancel session</ActionButton>
                        )}
                    </div>
                )}
            </li>
        );
    };

    return (
        <div className="mx-auto max-w-3xl space-y-4">
            <Link href="/mentorship" className="inline-flex items-center gap-1 px-4 text-sm font-medium text-primary underline-offset-2 hover:underline sm:px-0">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />Mentorship
            </Link>

            <section aria-labelledby="mentorship-heading" className="space-y-4 rounded-2xl border bg-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                        <p className="group-label">{iAmMentor ? "You are the mentor" : "Your mentor"}</p>
                        <h1 id="mentorship-heading" className="mt-1 page-title">{mentorship.topic}</h1>
                    </div>
                    <Badge variant={active ? "default" : "secondary"}>{MENTORSHIP_STATUSES[mentorship.status]}</Badge>
                </div>
                <PersonCard person={other} actions={(active || mentorship.status === "ended") && (
                    <Button asChild size="sm" variant="outline">
                        <Link href={`/messaging/new?to=${other.id}`}><MessageSquareText className="mr-1.5 h-4 w-4" aria-hidden="true" />Message</Link>
                    </Button>
                )} />
                <div className="rounded-md bg-muted/50 p-3 text-sm">
                    <p className="mb-1 text-xs text-muted-foreground">{mentorship.mentee.firstName}&apos;s request · {timeAgo(mentorship.createdAt)}</p>
                    <p className="whitespace-pre-line">{mentorship.message}</p>
                </div>
                {mentorship.responseMessage && (
                    <div className="rounded-md bg-muted/50 p-3 text-sm">
                        <p className="mb-1 text-xs text-muted-foreground">{mentorship.mentor.firstName}&apos;s reply</p>
                        <p className="whitespace-pre-line">{mentorship.responseMessage}</p>
                    </div>
                )}

                {mentorship.status === "pending" && (iAmMentor
                    ? <RespondMentorshipForm mentorshipId={mentorship.id} menteeName={mentorship.mentee.firstName} />
                    : (
                        <div className="flex flex-wrap items-center gap-3">
                            <p className="text-sm text-muted-foreground">Waiting for {other.firstName} to reply.</p>
                            <ActionButton action={cancelMentorshipRequestAction.bind(null, mentorship.id)} size="sm" variant="outline">Cancel request</ActionButton>
                        </div>
                    ))}
            </section>

            {(active || sessions.length > 0) && (
                <section aria-labelledby="sessions-heading" className="rounded-2xl border bg-card p-5">
                    <h2 id="sessions-heading" className="font-semibold">Sessions</h2>
                    {upcoming.length === 0 && earlier.length === 0 && <p className="mt-1 text-sm text-muted-foreground">No sessions yet. Propose your first one below.</p>}
                    {upcoming.length > 0 && <ul aria-label="Upcoming sessions" className="divide-y">{upcoming.map(sessionCard)}</ul>}
                    {earlier.length > 0 && (
                        <details className="mt-2">
                            <summary className="cursor-pointer text-sm font-medium">Earlier sessions ({earlier.length})</summary>
                            <ul className="divide-y">{earlier.map(sessionCard)}</ul>
                        </details>
                    )}
                    {active && (
                        <div className="mt-4 border-t pt-4">
                            <h3 className="mb-3 text-sm font-semibold">Propose a session</h3>
                            <SessionForm mentorshipId={mentorship.id} minValue={isoToManilaInput(now)} />
                        </div>
                    )}
                </section>
            )}

            {active && (
                <details className="px-4 text-right sm:px-0">
                    <summary className="cursor-pointer text-sm font-medium text-muted-foreground">End this mentorship</summary>
                    <div className="mt-2 inline-flex flex-wrap items-center justify-end gap-2 rounded-md border bg-card p-3 text-sm">
                        <span>End it for both of you? Planned sessions are cancelled. You can still message each other.</span>
                        <ActionButton action={endMentorshipAction.bind(null, mentorship.id)} variant="destructive" size="sm">End mentorship</ActionButton>
                    </div>
                </details>
            )}
        </div>
    );
}
