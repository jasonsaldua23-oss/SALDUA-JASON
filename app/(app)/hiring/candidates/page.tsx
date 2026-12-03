import type { Metadata } from "next";
import Link from "next/link";
import NotFoundCard from "@/components/layout/NotFoundCard";
import { ArrowLeft, Lock, UserSearch } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import UserAvatar from "@/components/UserAvatar";
import ActionButton from "@/components/forms/ActionButton";
import { inputClass } from "@/components/forms/FormField";
import MatchBadge from "@/components/jobs/MatchBadge";
import StatusLabel from "@/components/match/StatusLabel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { inviteToApplyAction } from "@/lib/actions/hiring";
import { fileUrl } from "@/lib/files";
import { rankCandidatesFor } from "@/lib/jobs";
import { getViewer } from "@/lib/viewer";
import { listInvitedIds } from "@/models/hiring.model";
import { isJobOpen, listJobsByPoster } from "@/models/job.model";

export const metadata: Metadata = { title: "Find candidates" };

// employers only: graduates who are open to opportunities, ranked for one of the employer's open jobs
export default async function CandidatesPage({ searchParams }: { searchParams: { job?: string } }) {
    const viewer = await getViewer();
    // also checked here: moving between pages inside the app does not re-run the shared layout
    if (viewer.role !== "employer") return <NotFoundCard />;
    if (viewer.status !== "active") {
        return <Card className="mx-auto max-w-2xl"><EmptyState icon={Lock} title="Available after verification">You can search for candidates once career services verifies your organization.</EmptyState></Card>;
    }
    const openJobs = (await listJobsByPoster(viewer.id)).filter(isJobOpen);
    const job = openJobs.find((j) => String(j.id) === searchParams.job) ?? openJobs[0];
    const [candidates, invited] = job ? await Promise.all([rankCandidatesFor(job), listInvitedIds(job.id)]) : [[], new Set<number>()];

    return (
        <div className="space-y-4">
            <Link href="/hiring" className="inline-flex items-center gap-1 px-4 text-sm font-medium text-primary underline-offset-2 hover:underline sm:px-0">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />Hiring
            </Link>
            <section aria-labelledby="candidates-heading" className="space-y-3 rounded-2xl border bg-card p-5">
                <h1 id="candidates-heading" className="page-title">Find candidates</h1>
                <p className="text-sm text-muted-foreground">
                    Verified graduates who are open to opportunities, ranked by how well they match your job. People who already applied are in your applicants list instead.
                </p>
                {openJobs.length > 0 && (
                    <form method="get" className="flex flex-wrap items-end gap-2">
                        <div className="min-w-[14rem] flex-1 space-y-1">
                            <label htmlFor="job" className="text-sm font-medium">For the job</label>
                            <select id="job" name="job" defaultValue={job?.id} className={inputClass}>
                                {openJobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
                            </select>
                        </div>
                        <Button type="submit" variant="outline">Show candidates</Button>
                    </form>
                )}
            </section>

            {!job ? (
                <Card><EmptyState icon={UserSearch} title="Post a job first" action={<Button asChild><Link href="/jobs/new">Post a job</Link></Button>}>
                    Candidates are ranked against the requirements of one of your open jobs.
                </EmptyState></Card>
            ) : candidates.length === 0 ? (
                <Card><EmptyState icon={UserSearch} title="No candidates yet">
                    No graduate who is open to opportunities is left to invite for this job. New graduates turn it on every week.
                </EmptyState></Card>
            ) : (
                <ul aria-label={`Candidates for ${job.title}`} className="space-y-3">
                    {candidates.map(({ person, match }) => {
                        const name = `${person.firstName} ${person.lastName}`;
                        // employers see skills, credentials and experience; a graduate's private preferences stay private
                        const shown = match.parts.filter((part) => part.key !== "preferences").flatMap((part) => part.items);
                        return (
                            <li key={person.id}>
                                <article aria-label={name} className="space-y-3 rounded-2xl border bg-card p-4">
                                    <div className="flex flex-wrap items-start gap-3">
                                        <UserAvatar firstName={person.firstName} lastName={person.lastName} photoUrl={fileUrl(person.photoFileId)} className="h-12 w-12" />
                                        <div className="min-w-0 flex-1">
                                            <h2 className="font-semibold"><Link href={`/u/${person.slug}`} className="underline-offset-2 hover:underline">{name}</Link></h2>
                                            <p className="truncate text-sm">{person.headline}</p>
                                            <p className="text-xs text-muted-foreground">{[person.program && `${person.program} · Class of ${person.gradYear}`, person.location].filter(Boolean).join(" · ")}</p>
                                        </div>
                                        <MatchBadge score={match.score} missingRequired={match.missingRequired.length > 0} />
                                    </div>
                                    <ul aria-label="Requirements" className="flex flex-wrap gap-1.5">
                                        {shown.map((item) => (
                                            <li key={item.key} className="flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs">
                                                {item.label}<StatusLabel status={item.status} className="px-1.5 py-0" />
                                            </li>
                                        ))}
                                    </ul>
                                    {invited.has(person.id)
                                        ? <Badge variant="secondary">Invited</Badge>
                                        : <ActionButton action={inviteToApplyAction.bind(null, job.id, person.id)} size="sm" aria-label={`Invite ${name} to apply`}>Invite to apply</ActionButton>}
                                </article>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}
