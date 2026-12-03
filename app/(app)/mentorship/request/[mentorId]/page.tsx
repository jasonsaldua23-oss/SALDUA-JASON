import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import NotFoundCard from "@/components/layout/NotFoundCard";
import { ArrowLeft, Lock } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import RequestMentorForm from "@/components/mentorship/RequestMentorForm";
import PersonCard from "@/components/network/PersonCard";
import { Card } from "@/components/ui/card";
import { parsePositiveInt } from "@/lib/forms";
import { getViewer } from "@/lib/viewer";
import { countActiveMentees, findActiveAlumniCard, findOpenMentorship, getMentorSettings } from "@/models/mentorship.model";
import { getCareerPreferences } from "@/models/profile.model";

export const metadata: Metadata = { title: "Ask a mentor" };

export default async function RequestMentorPage({ params, searchParams }: { params: { mentorId: string }, searchParams: { topic?: string } }) {
    const viewer = await getViewer();
    if (viewer.role !== "alumni") return <NotFoundCard />;
    const mentorId = parsePositiveInt(params.mentorId);
    const mentor = mentorId ? await findActiveAlumniCard(mentorId) : undefined;
    const settings = mentor ? await getMentorSettings(mentor.id) : undefined;
    if (!mentor || !settings || mentor.id === viewer.id) return <NotFoundCard />;
    const open = await findOpenMentorship(viewer.id, mentor.id);
    if (open) redirect(`/mentorship/${open}`);

    const back = (
        <Link href="/mentorship/find" className="inline-flex items-center gap-1 px-4 text-sm font-medium text-primary underline-offset-2 hover:underline sm:px-0">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />Find a mentor
        </Link>
    );
    const full = !settings.accepting || (await countActiveMentees(mentor.id)) >= settings.maxMentees;
    if (full || viewer.status !== "active") {
        return (
            <div className="mx-auto max-w-2xl space-y-3">{back}
                <Card><EmptyState icon={Lock} title={full ? `${mentor.firstName} is not taking mentees right now` : "Requests open after verification"}>
                    {full ? "Their places are full. Try another mentor." : "You can ask for a mentor once career services verifies your account."}
                </EmptyState></Card>
            </div>
        );
    }

    const interests = (await getCareerPreferences(viewer.id)).careerAreas;
    const defaultTopic = settings.topics.find((t) => t === searchParams.topic) ?? settings.topics.find((t) => interests.includes(t)) ?? settings.topics[0];

    return (
        <div className="mx-auto max-w-2xl space-y-3">
            {back}
            <section aria-labelledby="request-heading" className="space-y-4 rounded-2xl border bg-card p-5 sm:p-6">
                <h1 id="request-heading" className="page-title">Ask {mentor.firstName} to be your mentor</h1>
                <div className="rounded-md border bg-muted/40 px-3">
                    <PersonCard person={mentor} />
                    {settings.about && <p className="whitespace-pre-line pb-3 text-sm">{settings.about}</p>}
                    <p className="pb-3 text-xs text-muted-foreground">Usually free: {settings.availability}</p>
                </div>
                <RequestMentorForm mentorId={mentor.id} mentorName={mentor.firstName} topics={settings.topics} defaultTopic={defaultTopic} />
            </section>
        </div>
    );
}
