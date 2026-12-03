import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, HeartHandshake, Search, Settings2 } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import PersonCard from "@/components/network/PersonCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { MENTORSHIP_STATUSES } from "@/lib/constants";
import { fullDateTime, timeAgo } from "@/lib/relative-time";
import { getViewer } from "@/lib/viewer";
import { getMentorSettings, listMentorshipsFor, nextSession, type IMentorship } from "@/models/mentorship.model";

export const metadata: Metadata = { title: "Mentorship" };

export default async function MentorshipPage() {
    const viewer = await getViewer();
    if (viewer.role !== "alumni") {
        return <Card className="mx-auto max-w-2xl"><EmptyState icon={HeartHandshake} title="Mentorship is between alumni">Experienced graduates guide recent ones here.</EmptyState></Card>;
    }

    const [all, settings] = await Promise.all([listMentorshipsFor(viewer.id), getMentorSettings(viewer.id)]);
    const incoming = all.filter((m) => m.status === "pending" && m.mentorId === viewer.id);
    const outgoing = all.filter((m) => m.status === "pending" && m.menteeId === viewer.id);
    const active = all.filter((m) => m.status === "accepted");
    const past = all.filter((m) => !["pending", "accepted"].includes(m.status));
    const nextByMentorship = new Map(await Promise.all(active.map(async (m) => [m.id, await nextSession(m.id)] as const)));

    const row = (m: IMentorship, detail: string, extra?: React.ReactNode) => {
        const other = m.mentorId === viewer.id ? m.mentee : m.mentor;
        return (
            <div key={m.id}>
                <PersonCard person={other} detail={detail} actions={
                    <Button asChild size="sm" variant="outline"><Link href={`/mentorship/${m.id}`}>Open</Link></Button>
                } />
                {extra}
            </div>
        );
    };

    return (
        <div className="mx-auto max-w-3xl space-y-4">
            <section aria-labelledby="mentorship-heading" className="rounded-2xl border bg-card p-5">
                <h1 id="mentorship-heading" className="page-title">Mentorship</h1>
                <p className="mt-1 text-sm text-muted-foreground">Learn from graduates who walked the path before you, and guide the ones after you.</p>
                <div className="mt-4 flex flex-wrap gap-2">
                    <Button asChild><Link href="/mentorship/find"><Search className="mr-1.5 h-4 w-4" aria-hidden="true" />Find a mentor</Link></Button>
                    <Button asChild variant="outline"><Link href="/mentorship/settings"><Settings2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
                        {settings ? "Mentor settings" : "Become a mentor"}</Link></Button>
                </div>
                {settings && (
                    <p className="mt-3 text-xs text-muted-foreground">
                        {settings.accepting ? `You are open to mentoring (up to ${settings.maxMentees} at a time).` : "You are not taking mentees right now."}
                    </p>
                )}
            </section>

            {incoming.length > 0 && (
                <section aria-labelledby="incoming-heading" className="rounded-2xl border bg-card px-4 pb-2 pt-4">
                    <h2 id="incoming-heading" className="font-semibold">Requests for you <span className="tabular text-sm font-normal text-muted-foreground">{incoming.length}</span></h2>
                    <div className="divide-y">{incoming.map((m) => row(m, `${m.topic} · asked ${timeAgo(m.createdAt)}`))}</div>
                </section>
            )}

            <section aria-labelledby="active-heading" className="rounded-2xl border bg-card px-4 pb-2 pt-4">
                <h2 id="active-heading" className="font-semibold">Your mentorships</h2>
                {active.length === 0 ? (
                    <EmptyState icon={HeartHandshake} title="No active mentorships" className="py-8">
                        Find a mentor who matches your goals, or open yourself to mentoring in your settings.
                    </EmptyState>
                ) : (
                    <div className="divide-y">
                        {active.map((m) => {
                            const next = nextByMentorship.get(m.id);
                            return row(m, `${m.mentorId === viewer.id ? "Your mentee" : "Your mentor"} · ${m.topic}`, next && (
                                <p className="-mt-1 mb-3 flex items-center gap-1.5 pl-[3.75rem] text-xs text-muted-foreground">
                                    <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                                    Next session {fullDateTime(next.scheduledAt)}{next.status === "proposed" && " (waiting for confirmation)"}
                                </p>
                            ));
                        })}
                    </div>
                )}
            </section>

            {outgoing.length > 0 && (
                <section aria-labelledby="outgoing-heading" className="rounded-2xl border bg-card px-4 pb-2 pt-4">
                    <h2 id="outgoing-heading" className="font-semibold">Your requests</h2>
                    <div className="divide-y">{outgoing.map((m) => row(m, `${m.topic} · sent ${timeAgo(m.createdAt)}, waiting for reply`))}</div>
                </section>
            )}

            {past.length > 0 && (
                <details className="rounded-2xl border bg-card px-4 py-3">
                    <summary className="cursor-pointer font-semibold">Past requests and mentorships <span className="tabular text-sm font-normal text-muted-foreground">{past.length}</span></summary>
                    <div className="divide-y">
                        {past.map((m) => row(m, `${m.topic}`, <p className="-mt-1 mb-3 pl-[3.75rem]"><Badge variant="outline" className="font-normal">{MENTORSHIP_STATUSES[m.status]}</Badge></p>))}
                    </div>
                </details>
            )}
        </div>
    );
}
