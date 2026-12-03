import type { Metadata } from "next";
import Link from "next/link";
import NotFoundCard from "@/components/layout/NotFoundCard";
import { BriefcaseBusiness, Lock, Plus, UserSearch, Users } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import MatchBadge from "@/components/jobs/MatchBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { APPLICATION_STATUSES } from "@/lib/constants";
import { timeAgo } from "@/lib/relative-time";
import { getViewer } from "@/lib/viewer";
import { hiringStats, pipelineCounts, recentApplicants } from "@/models/hiring.model";
import { isJobOpen, listJobsByPoster } from "@/models/job.model";
import { getEmployerDetails } from "@/models/profile.model";

export const metadata: Metadata = { title: "Hiring" };

const STAGES = ["received", "shortlisted", "interview", "hired", "not_selected"] as const;

// employers only: their jobs, where every applicant stands, and who to look at next
export default async function HiringPage() {
    const viewer = await getViewer();
    // also checked here: moving between pages inside the app does not re-run the shared layout
    if (viewer.role !== "employer") return <NotFoundCard />;
    const org = await getEmployerDetails(viewer.id);
    if (viewer.status !== "active") {
        return (
            <Card className="mx-auto max-w-2xl">
                <EmptyState icon={Lock} title="Hiring opens after verification">
                    Career services is checking {org?.orgName ?? "your organization"}. You can post jobs and find candidates once it is verified.
                </EmptyState>
            </Card>
        );
    }

    const jobs = (await listJobsByPoster(viewer.id)).filter((job) => !job.hiddenAt);
    const [pipelines, stats, recent] = await Promise.all([
        pipelineCounts(jobs.map((job) => job.id)),
        hiringStats(viewer.id),
        recentApplicants(viewer.id),
    ]);
    const tiles = [
        { label: "Open jobs", value: stats.openJobs },
        { label: "Waiting for review", value: stats.toReview },
        { label: "New this week", value: stats.newThisWeek },
        { label: "At interview", value: stats.interviews },
        { label: "Hired", value: stats.hired },
    ];

    return (
        <div className="space-y-4">
            <section aria-labelledby="hiring-heading" className="rounded-2xl border bg-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-unknown">For employers</p>
                        <h1 id="hiring-heading" className="mt-1 text-2xl font-bold tracking-tight">Hiring</h1>
                        <p className="text-sm text-muted-foreground">{org?.orgName}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button asChild><Link href="/jobs/new"><Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />Post a job</Link></Button>
                        <Button asChild variant="outline"><Link href="/hiring/candidates"><UserSearch className="mr-1.5 h-4 w-4" aria-hidden="true" />Find candidates</Link></Button>
                    </div>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
                    {tiles.map((tile) => (
                        <div key={tile.label} className="rounded-md bg-muted p-3">
                            <dt className="text-xs text-muted-foreground">{tile.label}</dt>
                            <dd className="tabular text-2xl font-bold">{tile.value}</dd>
                        </div>
                    ))}
                </dl>
            </section>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
                <section aria-labelledby="jobs-heading" className="rounded-2xl border bg-card">
                    <h2 id="jobs-heading" className="border-b px-5 py-3 font-semibold">Your jobs and applicants</h2>
                    {jobs.length === 0 ? (
                        <EmptyState icon={BriefcaseBusiness} title="No jobs yet" action={<Button asChild><Link href="/jobs/new">Post your first job</Link></Button>}>
                            Graduates who match well are told about each new job, and you see every applicant&apos;s match.
                        </EmptyState>
                    ) : (
                        <ul className="divide-y">
                            {jobs.map((job) => {
                                const pipeline = pipelines.get(job.id)!;
                                const total = STAGES.reduce((sum, stage) => sum + pipeline[stage], 0);
                                return (
                                    <li key={job.id} className="space-y-3 px-5 py-4">
                                        <div className="flex flex-wrap items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <h3 className="font-semibold"><Link href={`/jobs/${job.id}`} className="text-primary underline-offset-2 hover:underline">{job.title}</Link></h3>
                                                <p className="text-xs text-muted-foreground">Posted {timeAgo(job.createdAt)} · {total} applicant{total === 1 ? "" : "s"}</p>
                                            </div>
                                            {!isJobOpen(job) && <Badge variant="outline">Closed</Badge>}
                                        </div>
                                        <ol aria-label={`Applicants for ${job.title} by stage`} className="grid grid-cols-2 gap-1.5 text-center sm:grid-cols-5 sm:gap-1">
                                            {STAGES.map((stage) => (
                                                <li key={stage} className="rounded-md bg-muted px-1 py-2">
                                                    <Link href={`/jobs/${job.id}/applicants?status=${stage}`} className="block">
                                                        <span className="tabular block text-lg font-bold">{pipeline[stage]}</span>
                                                        <span className="block truncate text-[11px] text-muted-foreground">{APPLICATION_STATUSES[stage]}</span>
                                                    </Link>
                                                </li>
                                            ))}
                                        </ol>
                                        <div className="flex flex-wrap gap-2">
                                            <Button asChild size="sm"><Link href={`/jobs/${job.id}/applicants`}><Users className="mr-1.5 h-4 w-4" aria-hidden="true" />Review applicants</Link></Button>
                                            {isJobOpen(job) && (
                                                <Button asChild size="sm" variant="outline"><Link href={`/hiring/candidates?job=${job.id}`}>Find candidates</Link></Button>
                                            )}
                                            <Button asChild size="sm" variant="ghost"><Link href={`/jobs/${job.id}/edit`}>Edit</Link></Button>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </section>

                <section aria-labelledby="recent-heading" className="h-fit rounded-2xl border bg-card">
                    <h2 id="recent-heading" className="border-b px-5 py-3 font-semibold">Latest applicants</h2>
                    {recent.length === 0 ? <p className="px-5 py-4 text-sm text-muted-foreground">No applications yet.</p> : (
                        <ul className="divide-y">
                            {recent.map((applicant) => (
                                <li key={applicant.applicationId} className="space-y-1 px-5 py-3">
                                    <div className="flex items-start justify-between gap-2">
                                        <Link href={`/jobs/${applicant.jobId}/applicants`} className="text-sm font-medium underline-offset-2 hover:underline">{applicant.name}</Link>
                                        <MatchBadge score={applicant.matchScore} missingRequired={applicant.missingRequired} />
                                    </div>
                                    <p className="text-xs text-muted-foreground">{applicant.jobTitle} · {APPLICATION_STATUSES[applicant.status]} · {timeAgo(applicant.createdAt)}</p>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>
        </div>
    );
}
