import type { Metadata } from "next";
import Link from "next/link";
import NotFoundCard from "@/components/layout/NotFoundCard";
import { ArrowLeft, CircleHelp, PartyPopper, Route } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import CreatePlanForm from "@/components/plans/CreatePlanForm";
import ResourceLine from "@/components/plans/ResourceLine";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { parsePositiveInt } from "@/lib/forms";
import { matchFor } from "@/lib/jobs";
import { DEFAULT_WEEKLY_HOURS } from "@/lib/planner";
import { getViewer } from "@/lib/viewer";
import { getJob, isJobOpen } from "@/models/job.model";
import { findPlanForJob, reviewedResourceFinder } from "@/models/plan.model";

export const metadata: Metadata = { title: "Skill gap" };

const points = (gain: number) => (gain < 1 ? "less than 1 point" : `${Math.round(gain)} point${Math.round(gain) === 1 ? "" : "s"}`);

export default async function SkillGapPage({ params }: { params: { id: string } }) {
    const viewer = await getViewer();
    const id = parsePositiveInt(params.id);
    const job = id ? await getJob(id) : undefined;
    if (!job || job.hiddenAt || viewer.role !== "alumni" || job.posterId === viewer.id) return <NotFoundCard />;

    const [match, resourceFor, planId] = await Promise.all([
        matchFor(viewer.id, job),
        reviewedResourceFinder(),
        findPlanForJob(viewer.id, job.id),
    ]);
    const raw = match.parts.reduce((sum, part) => sum + part.points * part.earned, 0);
    const ifClosed = Math.min(100, Math.round(raw + match.gaps.reduce((sum, gap) => sum + gap.gain, 0)));

    return (
        <div className="mx-auto max-w-3xl space-y-4">
            <div>
                <Link href={`/jobs/${job.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-2 hover:underline">
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />{job.title}
                </Link>
            </div>

            <section aria-labelledby="gap-heading" className="rounded-2xl border bg-card p-5">
                <p className="group-label">Skill gap</p>
                <h1 id="gap-heading" className="mt-1 page-title">{job.title} · {job.orgName}</h1>
                <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <div className="rounded-md bg-muted p-3"><dt className="text-xs text-muted-foreground">Your match now</dt><dd className="tabular text-2xl font-bold">{match.score}%</dd></div>
                    <div className="rounded-md bg-muted p-3"><dt className="text-xs text-muted-foreground">If you close every gap</dt><dd className="tabular text-2xl font-bold text-primary">{ifClosed}%</dd></div>
                    <div className="rounded-md bg-muted p-3"><dt className="text-xs text-muted-foreground">Gaps to close</dt><dd className="tabular text-2xl font-bold">{match.gaps.length}</dd></div>
                </dl>
                {match.missingRequired.length > 0 && (
                    <p role="note" className="mt-3 rounded-md border border-unmet/30 bg-unmet/5 px-3 py-2 text-sm">
                        The job requires {match.missingRequired.join(", ")}. That comes first: without it the job ranks lower however high your score is.
                    </p>
                )}
            </section>

            {match.gaps.length === 0 ? (
                <Card><EmptyState icon={PartyPopper} title="No gaps for this job"
                    action={isJobOpen(job) ? <Button asChild><Link href={`/jobs/${job.id}/apply`}>Apply now</Link></Button> : undefined}>
                    Your profile meets every requirement you have filled in.{match.unknowns.length > 0 && " Fill in the parts below to be sure."}
                </EmptyState></Card>
            ) : (
                <section aria-labelledby="gaps-heading" className="rounded-2xl border bg-card">
                    <h2 id="gaps-heading" className="border-b px-5 py-3 font-semibold">What to work on, most important first</h2>
                    <ol className="divide-y">
                        {match.gaps.map((gap, i) => (
                            <li key={gap.key} className="flex gap-3 px-5 py-4">
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-secondary text-sm font-semibold text-primary" aria-hidden="true">{i + 1}</span>
                                <div className="min-w-0 flex-1 space-y-1">
                                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                                        <h3 className="font-medium">{gap.label} <Badge variant={gap.mandatory ? "destructive" : "secondary"} className="ml-1 align-middle font-normal">{gap.tag}</Badge></h3>
                                        <span className="tabular text-sm font-semibold text-met">+{points(gap.gain)}</span>
                                    </div>
                                    <p className="text-sm text-muted-foreground">{gap.detail}</p>
                                    {gap.kind === "experience"
                                        ? <p className="text-xs text-muted-foreground">Builds while you work, intern or do project work in this field.</p>
                                        : <ResourceLine resource={resourceFor(gap)} />}
                                </div>
                            </li>
                        ))}
                    </ol>
                </section>
            )}

            {match.unknowns.length > 0 && (
                <section aria-labelledby="unknown-heading" className="rounded-2xl border bg-card p-5">
                    <h2 id="unknown-heading" className="flex items-center gap-2 font-semibold"><CircleHelp className="h-5 w-5 text-unknown" aria-hidden="true" />Not filled in yet</h2>
                    <p className="mt-1 text-sm text-muted-foreground">These count as zero until you add them. Your match could be up to {match.upTo}%.</p>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                        {match.unknowns.map((item) => <li key={item.key}>{item.label}: {item.detail}</li>)}
                    </ul>
                    <Button asChild variant="outline" size="sm" className="mt-3"><Link href={`/u/${viewer.slug}`}>Update your profile</Link></Button>
                </section>
            )}

            {match.gaps.length > 0 && (
                <section aria-labelledby="plan-heading" className="rounded-2xl border bg-card p-5">
                    <h2 id="plan-heading" className="flex items-center gap-2 font-semibold"><Route className="h-5 w-5 text-primary" aria-hidden="true" />Development plan</h2>
                    {planId ? (
                        <>
                            <p className="mt-1 text-sm text-muted-foreground">You already have a plan for this job.</p>
                            <Button asChild className="mt-3"><Link href={`/plans/${planId}`}>Open your plan</Link></Button>
                        </>
                    ) : (
                        <>
                            <p className="mb-3 mt-1 text-sm text-muted-foreground">Turn these gaps into a step-by-step plan with target dates and progress tracking.</p>
                            <CreatePlanForm jobId={job.id} defaultHours={DEFAULT_WEEKLY_HOURS} />
                        </>
                    )}
                </section>
            )}
        </div>
    );
}
