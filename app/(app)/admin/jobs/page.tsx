import type { Metadata } from "next";
import Link from "next/link";
import { BriefcaseBusiness } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import ModerationFilters from "@/components/admin/ModerationFilters";
import Pager from "@/components/admin/Pager";
import ActionButton from "@/components/forms/ActionButton";
import { Badge } from "@/components/ui/badge";
import { setJobHiddenAction } from "@/lib/actions/admin";
import { requireAdmin } from "@/lib/auth/guards";
import { parsePage } from "@/lib/forms";
import { dayLabel } from "@/lib/relative-time";
import { ADMIN_PAGE_SIZE, listJobsForModeration } from "@/models/admin.model";
import PageHeader from "@/components/layout/PageHeader";

export const metadata: Metadata = { title: "Jobs" };

export default async function AdminJobsPage({ searchParams }: { searchParams: { q?: string, show?: string, page?: string } }) {
    await requireAdmin();
    const show = (["hidden", "reported"] as const).find((s) => s === searchParams.show) ?? "all";
    const q = searchParams.q?.trim().slice(0, 100) || undefined;
    const page = parsePage(searchParams.page);
    const rows = await listJobsForModeration({ q, show, page });
    const jobs = rows.slice(0, ADMIN_PAGE_SIZE);

    return (
        <>
        <PageHeader id="jobs-heading" title="Jobs" description="Every job posted on Skillbridge. Hide one that breaks the posting rules; you can show it again later." />
        <section aria-labelledby="jobs-heading" className="overflow-hidden rounded-2xl border bg-card">
            <div className="space-y-3 border-b p-4">
                <ModerationFilters q={q} show={show} label="Title or organization" />
            </div>
            {jobs.length === 0 ? <EmptyState icon={BriefcaseBusiness} title="No jobs here">Try another filter.</EmptyState> : (
                <ul className="divide-y">
                    {jobs.map((job) => (
                        <li key={job.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
                            <div className="min-w-0 flex-1">
                                <p className="font-medium"><Link href={`/jobs/${job.id}`} className="text-primary underline underline-offset-2">{job.title}</Link> · {job.orgName}</p>
                                <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                                    Posted by <Link href={`/u/${job.posterSlug}`} className="font-medium text-foreground underline-offset-2 hover:underline">{job.posterName}</Link>
                                    · {dayLabel(job.createdAt)} · {job.applicants} applicant{job.applicants === 1 ? "" : "s"}
                                    {job.status === "closed" && <Badge variant="outline" className="font-normal">Closed</Badge>}
                                    {job.hiddenAt && <Badge variant="destructive" className="font-normal">Hidden</Badge>}
                                    {job.reports > 0 && <Badge variant="secondary" className="font-normal">{job.reports} open report{job.reports === 1 ? "" : "s"}</Badge>}
                                </p>
                            </div>
                            <ActionButton action={setJobHiddenAction.bind(null, job.id, !job.hiddenAt)} size="sm" variant={job.hiddenAt ? "outline" : "ghost"}
                                className={job.hiddenAt ? "" : "text-destructive"} aria-label={`${job.hiddenAt ? "Show" : "Hide"} ${job.title}`}>
                                {job.hiddenAt ? "Show again" : "Hide"}
                            </ActionButton>
                        </li>
                    ))}
                </ul>
            )}
            <Pager page={page} hasMore={rows.length > ADMIN_PAGE_SIZE} base={{ ...(q ? { q } : {}), ...(show !== "all" ? { show } : {}) }} path="/admin/jobs" />
        </section>
        </>
    );
}
