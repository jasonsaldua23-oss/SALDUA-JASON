import type { Metadata } from "next";
import Link from "next/link";
import NotFoundCard from "@/components/layout/NotFoundCard";
import { ArrowLeft, CalendarClock, Check, Hourglass } from "lucide-react";
import ActionButton from "@/components/forms/ActionButton";
import { formatDate } from "@/components/jobs/JobCard";
import PlanItemControls from "@/components/plans/PlanItemControls";
import ResourceLine from "@/components/plans/ResourceLine";
import WeeklyHoursForm from "@/components/plans/WeeklyHoursForm";
import { Badge } from "@/components/ui/badge";
import { deletePlanAction } from "@/lib/actions/plans";
import { SKILL_LEVELS, isCommunityRole, type SkillLevel } from "@/lib/constants";
import { parsePositiveInt } from "@/lib/forms";
import { matchFor } from "@/lib/jobs";
import { PLAN_STATUSES, planProgress, schedule } from "@/lib/planner";
import { manilaToday } from "@/lib/time";
import { cn } from "@/lib/utils";
import { getViewer } from "@/lib/viewer";
import { getJob, loadCandidate } from "@/models/job.model";
import { getPlan } from "@/models/plan.model";

export const metadata: Metadata = { title: "Development plan" };

const STATUS_STYLE = { todo: "bg-muted text-muted-foreground", doing: "bg-unknown/10 text-unknown", done: "bg-met/10 text-met", skipped: "bg-muted text-muted-foreground line-through" };

export default async function PlanPage({ params }: { params: { id: string } }) {
    const viewer = await getViewer();
    if (!isCommunityRole(viewer.role)) return <NotFoundCard />;
    const id = parsePositiveInt(params.id);
    const plan = id ? await getPlan(id) : undefined;
    if (!plan || plan.userId !== viewer.id) return <NotFoundCard />;

    const items = schedule(plan.items, plan.startedOn, plan.weeklyHours);
    const progress = planProgress(plan.items);
    const [job, profile] = await Promise.all([
        plan.jobId ? getJob(plan.jobId) : Promise.resolve(undefined),
        loadCandidate(viewer.id),
    ]);
    const match = job && !job.hiddenAt ? await matchFor(viewer.id, job) : undefined;
    const inProfile = (item: typeof items[number]) =>
        item.kind === "skill" ? (profile.skills.get(item.skillId ?? 0) ?? 0) >= item.need
            : item.kind === "credential" ? profile.credentials.has(item.credentialId ?? 0) : true;
    const needText = (item: typeof items[number]) =>
        item.kind === "skill" ? `${item.have ? `${SKILL_LEVELS[item.have as SkillLevel]} now, ` : ""}needs ${SKILL_LEVELS[item.need as SkillLevel]}`
            : item.kind === "credential" ? `${item.tag} credential` : `${item.have ? `${Math.round(item.have * 10) / 10} year(s) so far` : "Builds while you work"}`;

    return (
        <div className="mx-auto max-w-3xl space-y-4">
            <div>
                <Link href="/plans" className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-2 hover:underline">
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />All plans
                </Link>
            </div>

            <section aria-labelledby="plan-heading" className="space-y-4 rounded-2xl border bg-card p-5">
                <div>
                    <p className="group-label">Development plan</p>
                    <h1 id="plan-heading" className="mt-1 page-title">{plan.title}</h1>
                    <p className="text-sm text-muted-foreground">
                        Started {formatDate(plan.startedOn)}
                        {job && !job.hiddenAt && <> · <Link href={`/jobs/${job.id}`} className="text-primary underline-offset-2 hover:underline">View the job</Link></>}
                        {match && <> · your match now: <span className="font-semibold text-foreground">{match.score}%</span></>}
                    </p>
                </div>
                <div>
                    <div className="mb-1 flex justify-between text-sm"><span className="font-medium">Progress</span><span className="tabular">{progress.done} of {progress.total} done</span></div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Plan progress" aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100}>
                        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progress.percent}%` }} />
                    </div>
                </div>
                <WeeklyHoursForm planId={plan.id} weeklyHours={plan.weeklyHours} />
            </section>

            <section aria-labelledby="steps-heading" className="rounded-2xl border bg-card">
                <h2 id="steps-heading" className="border-b px-5 py-3 font-semibold">Steps</h2>
                <ol className="divide-y">
                    {items.map((item, i) => (
                        <li key={item.id} className="space-y-2 px-5 py-4" aria-label={`Step ${i + 1}: ${item.label}`}>
                            <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <h3 className={cn("font-medium", item.status === "skipped" && "text-muted-foreground line-through")}>
                                        <span className="mr-1 text-muted-foreground">{i + 1}.</span>{item.label}
                                    </h3>
                                    <p className="text-sm text-muted-foreground">{needText(item)}</p>
                                </div>
                                <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold", STATUS_STYLE[item.status])}>
                                    {item.status === "done" && <Check className="h-3.5 w-3.5" aria-hidden="true" />}{PLAN_STATUSES[item.status]}
                                </span>
                            </div>
                            {item.kind !== "experience" && <ResourceLine resource={item.resource} hours={item.hours} />}
                            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                {item.parallel ? <Hourglass className="h-3.5 w-3.5" aria-hidden="true" /> : <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />}
                                {item.due
                                    ? <>{item.parallel ? "Alongside the rest, by" : `About ${item.studyWeeks} week${item.studyWeeks === 1 ? "" : "s"}, target`} {formatDate(item.due)}</>
                                    : "Skipped: takes no time in the plan"}
                                {item.status === "done" && item.doneAt && <> · done {formatDate(manilaToday(new Date(item.doneAt)))}</>}
                            </p>
                            {item.status === "done" && item.kind !== "experience" && inProfile(item) && (
                                <p className="text-xs text-met"><Badge variant="secondary" className="font-normal">In your profile</Badge></p>
                            )}
                            <PlanItemControls itemId={item.id} status={item.status} label={item.label}
                                canAddToProfile={item.kind !== "experience" && !inProfile(item)} />
                        </li>
                    ))}
                </ol>
            </section>

            <details className="px-4 text-right sm:px-0">
                <summary className="cursor-pointer text-sm font-medium text-destructive">Delete this plan</summary>
                <div className="mt-2 inline-flex flex-wrap items-center justify-end gap-2 rounded-md border bg-card p-3 text-sm">
                    <span>Delete the plan and its progress? Your profile is not changed.</span>
                    <ActionButton action={deletePlanAction.bind(null, plan.id)} variant="destructive" size="sm">Yes, delete</ActionButton>
                </div>
            </details>
        </div>
    );
}
