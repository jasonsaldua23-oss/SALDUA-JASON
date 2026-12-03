import type { Metadata } from "next";
import Link from "next/link";
import NotFoundCard from "@/components/layout/NotFoundCard";
import { Clock, HeartHandshake } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import PageHeader from "@/components/layout/PageHeader";
import { inputClass } from "@/components/forms/FormField";
import PersonCard from "@/components/network/PersonCard";
import { Button } from "@/components/ui/button";
import { MENTOR_TOPICS } from "@/lib/constants";
import { rankMentors } from "@/lib/mentors";
import { getViewer } from "@/lib/viewer";
import { listConnectionIds } from "@/models/connection.model";
import { findOpenMentorship, listMentorCandidates } from "@/models/mentorship.model";
import { getCareerPreferences } from "@/models/profile.model";

export const metadata: Metadata = { title: "Find a mentor" };

export default async function FindMentorPage({ searchParams }: { searchParams: { topic?: string } }) {
    const viewer = await getViewer();
    if (viewer.role !== "alumni") return <NotFoundCard />;
    const topic = MENTOR_TOPICS.find((t) => t === searchParams.topic);
    const [prefs, connectionIds, candidates] = await Promise.all([
        getCareerPreferences(viewer.id),
        listConnectionIds(viewer.id),
        listMentorCandidates(viewer.id),
    ]);
    const ranked = rankMentors({
        program: viewer.program, gradYear: viewer.gradYear,
        interests: prefs.careerAreas, connectionIds: new Set(connectionIds),
    }, candidates, topic);
    const openByMentor = new Map(
        await Promise.all(ranked.map(async ({ mentor }) => [mentor.id, await findOpenMentorship(viewer.id, mentor.id)] as const)),
    );
    const canRequest = viewer.status === "active";

    return (
        <div className="mx-auto max-w-3xl space-y-4">
            <PageHeader id="find-heading" className="mb-2" title="Find a mentor" back={{ href: "/mentorship", label: "Mentorship" }}
                description="Graduates of your batch or earlier who have room for a mentee, best fit first. Add career interests to your profile for better suggestions." />
            <section aria-labelledby="find-heading" className="overflow-hidden rounded-2xl border bg-card">
                <div className="space-y-3 border-b p-4">
                    <form method="get" className="flex flex-wrap items-end gap-2">
                        <div className="min-w-[14rem] flex-1 space-y-1">
                            <label htmlFor="topic" className="text-sm font-medium">Topic</label>
                            <select id="topic" name="topic" defaultValue={topic ?? ""} className={inputClass}>
                                <option value="">Any topic</option>
                                {MENTOR_TOPICS.map((t) => <option key={t}>{t}</option>)}
                            </select>
                        </div>
                        <Button type="submit" variant="outline">Filter</Button>
                    </form>
                    {!canRequest && <p className="text-sm text-muted-foreground">You can send requests once career services verifies your account.</p>}
                </div>
                {ranked.length === 0 ? (
                    <EmptyState icon={HeartHandshake} title="No mentors available" action={topic ? <Button asChild variant="outline"><Link href="/mentorship/find">Show all topics</Link></Button> : undefined}>
                        {topic ? "Nobody with a free place helps with this topic right now." : "No mentors have free places right now. Check back soon."}
                    </EmptyState>
                ) : (
                    <ul className="divide-y px-4">
                        {ranked.map(({ mentor, reasons }) => {
                            const open = openByMentor.get(mentor.id);
                            return (
                                <li key={mentor.id} className="pb-3">
                                    <PersonCard person={mentor} actions={open
                                        ? <Button asChild size="sm" variant="secondary"><Link href={`/mentorship/${open}`}>View request</Link></Button>
                                        : canRequest
                                            ? <Button asChild size="sm"><Link href={`/mentorship/request/${mentor.id}${topic ? `?topic=${encodeURIComponent(topic)}` : ""}`}>Ask to be my mentor</Link></Button>
                                            : <Button size="sm" disabled>Ask to be my mentor</Button>} />
                                    <div className="space-y-1 pl-[3.75rem] text-xs">
                                        {reasons.length > 0 && <p className="text-primary">{reasons.join(" · ")}</p>}
                                        <p className="text-muted-foreground">Helps with: {mentor.topics.join(", ")}</p>
                                        <p className="flex items-center gap-1 text-muted-foreground"><Clock className="h-3 w-3" aria-hidden="true" />{mentor.availability}
                                            {" · "}{mentor.maxMentees - mentor.activeMentees} of {mentor.maxMentees} place{mentor.maxMentees === 1 ? "" : "s"} free</p>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </section>
        </div>
    );
}
