import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Bookmark } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import PageHeader from "@/components/layout/PageHeader";
import JobCard from "@/components/jobs/JobCard";
import SaveJobButton from "@/components/jobs/SaveJobButton";
import { Button } from "@/components/ui/button";
import { matchFor } from "@/lib/jobs";
import { getViewer } from "@/lib/viewer";
import { getJobs, listSavedJobIds } from "@/models/job.model";

export const metadata: Metadata = { title: "Saved jobs" };

export default async function SavedJobsPage() {
    const viewer = await getViewer();
    if (viewer.role !== "alumni") notFound();
    // jobs hidden by career services drop out of the list
    const savedIds = await listSavedJobIds(viewer.id);
    const jobs = (await getJobs(savedIds)).filter((job) => !job.hiddenAt || job.posterId === viewer.id);
    const isAlumni = viewer.role === "alumni";
    const items = await Promise.all(jobs.map(async (job) => ({
        job,
        match: isAlumni && job.posterId !== viewer.id ? await matchFor(viewer.id, job) : undefined,
    })));

    return (
        <div className="mx-auto max-w-3xl">
        <PageHeader id="saved-heading" title="Saved jobs" description="Jobs you want to come back to. They stay here until you remove them." />
        <section aria-labelledby="saved-heading" className="overflow-hidden rounded-2xl border bg-card">
            {items.length === 0 ? (
                <EmptyState icon={Bookmark} title="No saved jobs" action={<Button asChild><Link href="/jobs">Browse jobs</Link></Button>}>
                    Save jobs you want to come back to. They stay here until you remove them.
                </EmptyState>
            ) : (
                <div className="divide-y px-4">
                    {items.map(({ job, match }) => (
                        <div key={job.id}>
                            <JobCard job={job} match={match}
                                extra={<SaveJobButton jobId={job.id} saved />} />
                        </div>
                    ))}
                </div>
            )}
        </section>
        </div>
    );
}
