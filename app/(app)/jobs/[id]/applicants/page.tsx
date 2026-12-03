import type { Metadata } from "next";
import Link from "next/link";
import NotFoundCard from "@/components/layout/NotFoundCard";
import { ArrowLeft, MessageSquareText, Users } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import UserAvatar from "@/components/UserAvatar";
import ApplicationPreview from "@/components/jobs/ApplicationPreview";
import ApplicationStatusForm from "@/components/jobs/ApplicationStatusForm";
import MatchBadge from "@/components/jobs/MatchBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { APPLICATION_STATUSES } from "@/lib/constants";
import { fileUrl } from "@/lib/files";
import { parsePositiveInt } from "@/lib/forms";
import { timeAgo } from "@/lib/relative-time";
import { getViewer } from "@/lib/viewer";
import { getJob, listApplicationsForJob } from "@/models/job.model";
import { getProfileBasics } from "@/models/profile.model";

export const metadata: Metadata = { title: "Applicants" };

export default async function ApplicantsPage({ params, searchParams }: { params: { id: string }, searchParams: { status?: string } }) {
    const viewer = await getViewer();
    const id = parsePositiveInt(params.id);
    const job = id ? await getJob(id) : undefined;
    const isActiveAdmin = viewer.role === "admin" && viewer.status === "active";
    if (!job || (job.posterId !== viewer.id && !isActiveAdmin)) return <NotFoundCard />;

    const all = await listApplicationsForJob(job.id);
    const status = searchParams.status && searchParams.status in APPLICATION_STATUSES ? searchParams.status : undefined;
    const applications = status ? all.filter((application) => application.status === status) : all;
    const basicsByApplicant = new Map(
        await Promise.all(applications.map(async (application) => [application.applicantId, await getProfileBasics(application.applicantId)] as const)),
    );
    const tab = (value: string | undefined, label: string, count: number) => (
        <Link key={value ?? "all"} href={value ? `/jobs/${job.id}/applicants?status=${value}` : `/jobs/${job.id}/applicants`} aria-current={status === value ? "page" : undefined}
            className="rounded-lg border px-3 py-1 text-sm font-medium hover:bg-muted aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground">
            {label} <span className="tabular">({count})</span>
        </Link>
    );

    return (
        <div className="mx-auto max-w-3xl space-y-4">
            <div className="px-1 sm:px-0">
                <Link href={`/jobs/${job.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-2 hover:underline">
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />{job.title}
                </Link>
                <h1 className="mt-2 text-2xl font-bold tracking-tight">Applicants</h1>
                <p className="text-sm text-muted-foreground">Best match first. Each applicant is notified and emailed when you change their status.</p>
            </div>

            <nav aria-label="Filter by status" className="flex flex-wrap gap-2 px-1 sm:px-0">
                {tab(undefined, "All", all.length)}
                {Object.entries(APPLICATION_STATUSES).map(([value, label]) => tab(value, label, all.filter((a) => a.status === value).length))}
            </nav>

            {applications.length === 0 ? (
                <Card><EmptyState icon={Users} title={all.length ? "No applicants with this status" : "No applicants yet"}>
                    {all.length ? "Choose another status above." : "Alumni who match this job well were told about it when you posted it."}
                </EmptyState></Card>
            ) : applications.map((application) => {
                const basics = basicsByApplicant.get(application.applicantId)!;
                const { snapshot } = application;
                const [firstName, ...rest] = snapshot.name.split(" ");
                return (
                    <div key={application.id}>
                        <article aria-label={snapshot.name} className="space-y-4 rounded-2xl border bg-card p-5">
                            <div className="flex flex-wrap items-start gap-3">
                                <UserAvatar firstName={firstName} lastName={rest.join(" ")} photoUrl={fileUrl(basics.photoFileId)} className="h-12 w-12" />
                                <div className="min-w-0 flex-1">
                                    <h2 className="font-semibold"><Link href={`/u/${snapshot.slug}`} className="underline-offset-2 hover:underline">{snapshot.name}</Link></h2>
                                    <p className="text-sm text-muted-foreground">{snapshot.headline}</p>
                                    <p className="text-xs text-muted-foreground">Applied {timeAgo(application.createdAt)}</p>
                                </div>
                                <div className="flex flex-col items-end gap-1">
                                    <MatchBadge score={application.matchScore} missingRequired={snapshot.match.missingRequired.length > 0} />
                                    <Badge variant="secondary">{APPLICATION_STATUSES[application.status]}</Badge>
                                </div>
                            </div>
                            {application.note && (
                                <blockquote className="whitespace-pre-line border-l-4 border-primary/40 pl-3 text-sm">{application.note}</blockquote>
                            )}
                            <details className="rounded-md border bg-muted/40 p-3">
                                <summary className="cursor-pointer text-sm font-medium">What they shared</summary>
                                <div className="mt-3"><ApplicationPreview snapshot={snapshot} /></div>
                            </details>
                            <ApplicationStatusForm applicationId={application.id} status={application.status} message={application.statusMessage} />
                            <Button asChild variant="outline" size="sm">
                                <Link href={`/messaging/new?to=${application.applicantId}`}><MessageSquareText className="mr-1.5 h-4 w-4" aria-hidden="true" />Message {firstName}</Link>
                            </Button>
                        </article>
                    </div>
                );
            })}
        </div>
    );
}
