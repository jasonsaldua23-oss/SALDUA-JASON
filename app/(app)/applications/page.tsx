import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CircleCheck, FileText } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import PageHeader from "@/components/layout/PageHeader";
import ActionButton from "@/components/forms/ActionButton";
import MatchBadge from "@/components/jobs/MatchBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { withdrawApplicationAction } from "@/lib/actions/jobs";
import { APPLICATION_STATUSES } from "@/lib/constants";
import { timeAgo } from "@/lib/relative-time";
import { getViewer } from "@/lib/viewer";
import { getJobs, isJobOpen, listApplicationsByApplicant } from "@/models/job.model";

export const metadata: Metadata = { title: "My applications" };

const STEPS = ["received", "shortlisted", "interview"] as const;

export default async function ApplicationsPage({ searchParams }: { searchParams: { applied?: string } }) {
    const viewer = await getViewer();
    if (viewer.role !== "alumni") notFound();
    const applications = await listApplicationsByApplicant(viewer.id);
    const jobs = new Map((await getJobs(applications.map((application) => application.jobId))).map((job) => [job.id, job]));

    return (
        <div className="mx-auto max-w-3xl space-y-4">
            <PageHeader id="applications-heading" className="mb-2" title="My applications"
                description="Every job you applied to and where it stands. You are notified when an employer moves your application." />
            {searchParams.applied && (
                <p role="status" className="mx-4 flex items-center gap-2 rounded-md border border-met/30 bg-met/5 px-4 py-3 text-sm font-medium sm:mx-0">
                    <CircleCheck className="h-5 w-5 text-met" aria-hidden="true" />Application sent. The employer was notified, and you will be too when they reply.
                </p>
            )}
            <section aria-labelledby="applications-heading" className="overflow-hidden rounded-2xl border bg-card">
                {applications.length === 0 ? (
                    <EmptyState icon={FileText} title="No applications yet" action={<Button asChild><Link href="/jobs">Find jobs that match you</Link></Button>}>
                        Jobs you apply to appear here with their status.
                    </EmptyState>
                ) : (
                    <ul className="divide-y">
                        {applications.map((application) => {
                            const job = jobs.get(application.jobId);
                            const withdrawn = !!application.withdrawnAt;
                            const finished = application.status === "hired" || application.status === "not_selected";
                            return (
                                <li key={application.id} className="space-y-2 p-4">
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <h2 className="font-semibold">
                                                {job && !job.hiddenAt
                                                    ? <Link href={`/jobs/${job.id}`} className="text-primary underline-offset-2 hover:underline">{job.title}</Link>
                                                    : <span>{job?.title ?? "Removed job"}</span>}
                                            </h2>
                                            <p className="text-sm">{job?.orgName}</p>
                                            <p className="text-xs text-muted-foreground">
                                                {withdrawn ? `Withdrawn ${timeAgo(application.withdrawnAt!)}` : `Applied ${timeAgo(application.createdAt)} · updated ${timeAgo(application.updatedAt)}`}
                                                {job && !isJobOpen(job) && " · No longer taking applications"}
                                            </p>
                                        </div>
                                        <div className="flex flex-col items-end gap-1">
                                            <Badge variant={withdrawn ? "outline" : application.status === "hired" ? "default" : "secondary"}>
                                                {withdrawn ? "Withdrawn" : APPLICATION_STATUSES[application.status]}
                                            </Badge>
                                            <MatchBadge score={application.matchScore} missingRequired={application.snapshot.match.missingRequired.length > 0} />
                                        </div>
                                    </div>
                                    {!withdrawn && !finished && (
                                        <ol aria-label="Progress" className="flex gap-1 text-xs">
                                            {STEPS.map((step) => {
                                                const reached = STEPS.indexOf(step) <= STEPS.indexOf(application.status as typeof STEPS[number]);
                                                return (
                                                    <li key={step} aria-current={application.status === step ? "step" : undefined}
                                                        className={`flex-1 rounded-sm border-t-4 pt-1 ${reached ? "border-primary font-medium" : "border-muted text-muted-foreground"}`}>
                                                        {APPLICATION_STATUSES[step]}
                                                    </li>
                                                );
                                            })}
                                        </ol>
                                    )}
                                    {application.statusMessage && !withdrawn && (
                                        <p className="rounded-md bg-muted px-3 py-2 text-sm"><span className="font-medium">Message from {job?.orgName ?? "the employer"}:</span> {application.statusMessage}</p>
                                    )}
                                    {!withdrawn && !finished && (
                                        <ActionButton action={withdrawApplicationAction.bind(null, application.id)} size="sm" variant="ghost" className="text-muted-foreground">
                                            Withdraw application
                                        </ActionButton>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </section>
        </div>
    );
}
