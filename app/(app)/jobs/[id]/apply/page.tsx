import type { Metadata } from "next";
import Link from "next/link";
import NotFoundCard from "@/components/layout/NotFoundCard";
import { ArrowLeft, Lock } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import ApplicationPreview from "@/components/jobs/ApplicationPreview";
import ApplyForm from "@/components/jobs/ApplyForm";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { isCommunityRole } from "@/lib/constants";
import { parsePositiveInt } from "@/lib/forms";
import { buildSnapshot, matchFor } from "@/lib/jobs";
import { getViewer } from "@/lib/viewer";
import { findApplication, getJob, isJobOpen } from "@/models/job.model";

export const metadata: Metadata = { title: "Apply" };

export default async function ApplyPage({ params }: { params: { id: string } }) {
    const viewer = await getViewer();
    if (!isCommunityRole(viewer.role)) return <NotFoundCard />;
    const id = parsePositiveInt(params.id);
    const job = id ? await getJob(id) : undefined;
    if (!job || job.hiddenAt) return <NotFoundCard />;

    const back = <Link href={`/jobs/${job.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-2 hover:underline"><ArrowLeft className="h-4 w-4" aria-hidden="true" />{job.title}</Link>;
    const blocked = (title: string, text: string) => (
        <div className="mx-auto max-w-2xl space-y-3">{back}<Card><EmptyState icon={Lock} title={title}>{text}</EmptyState></Card></div>
    );

    if (viewer.role !== "alumni") return blocked("Only alumni can apply", "Employers and career services can view jobs but not apply.");
    if (viewer.status !== "active") return blocked("Applying opens after verification", "You can apply once career services verifies your account.");
    if (job.posterId === viewer.id) return blocked("This is your own job", "You cannot apply to a job you posted.");
    if (!isJobOpen(job)) return blocked("Applications are closed", "This job is no longer accepting applications.");
    const existing = await findApplication(job.id, viewer.id);
    if (existing && !existing.withdrawnAt) {
        return (
            <div className="mx-auto max-w-2xl space-y-3">{back}
                <Card><EmptyState icon={Lock} title="You already applied" action={<Button asChild><Link href="/applications">See your applications</Link></Button>}>
                    You can follow its status on your applications page.
                </EmptyState></Card>
            </div>
        );
    }

    const snapshot = await buildSnapshot(viewer, await matchFor(viewer.id, job));

    return (
        <div className="mx-auto max-w-2xl space-y-4">
            <div>{back}</div>
            <section aria-labelledby="apply-heading" className="rounded-2xl border bg-card p-5 sm:p-6">
                <h1 id="apply-heading" className="page-title">Apply to {job.title}</h1>
                <p className="mt-1 text-sm text-muted-foreground">{job.orgName} will receive exactly this. Your uploaded files and private preferences are not shared.</p>
                <div className="my-5 rounded-md border bg-muted/40 p-4"><ApplicationPreview snapshot={snapshot} /></div>
                <p className="mb-4 text-sm">
                    Something missing? <Link href={`/u/${viewer.slug}`} className="font-semibold text-primary underline-offset-2 hover:underline">Update your profile</Link> first, then come back.
                </p>
                <ApplyForm jobId={job.id} orgName={job.orgName} />
            </section>
        </div>
    );
}
