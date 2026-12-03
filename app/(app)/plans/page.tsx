import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Route } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import PageHeader from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/components/jobs/JobCard";
import { planProgress, schedule } from "@/lib/planner";
import { getViewer } from "@/lib/viewer";
import { listPlans } from "@/models/plan.model";

export const metadata: Metadata = { title: "Development plans" };

export default async function PlansPage() {
    const viewer = await getViewer();
    if (viewer.role !== "alumni") notFound();
    const plans = await listPlans(viewer.id);

    return (
        <div className="mx-auto max-w-3xl">
        <PageHeader id="plans-heading" title="Development plans" description="Each plan works toward one job: what to learn, in what order, and by when." />
        <section aria-labelledby="plans-heading" className="overflow-hidden rounded-2xl border bg-card">
            {plans.length === 0 ? (
                <EmptyState icon={Route} title="No plans yet" action={viewer.role === "alumni" ? <Button asChild><Link href="/jobs">Find a job to work toward</Link></Button> : undefined}>
                    Open a job, choose &ldquo;See your skill gap&rdquo;, then make a plan from it.
                </EmptyState>
            ) : (
                <ul className="divide-y">
                    {plans.map((plan) => {
                        const progress = planProgress(plan.items);
                        const next = schedule(plan.items, plan.startedOn, plan.weeklyHours).find((item) => item.status === "todo" || item.status === "doing");
                        return (
                            <li key={plan.id} className="space-y-2 p-4">
                                <div className="flex flex-wrap items-baseline justify-between gap-2">
                                    <h2 className="font-semibold"><Link href={`/plans/${plan.id}`} className="text-primary underline-offset-2 hover:underline">{plan.title}</Link></h2>
                                    <span className="tabular text-sm text-muted-foreground">{progress.done} of {progress.total} done</span>
                                </div>
                                <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={`${plan.title} progress`}
                                    aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100}>
                                    <div className="h-full rounded-full bg-primary" style={{ width: `${progress.percent}%` }} />
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    {next ? <>Next: {next.label}{next.due && ` · target ${formatDate(next.due)}`}</> : "Everything in this plan is done or skipped."}
                                </p>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
        </div>
    );
}
