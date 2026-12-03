"use client";
import { useFormState } from "react-dom";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { saveRatingsAction } from "@/lib/actions/evaluation";
import type { PoolJob } from "@/lib/evaluation";
import type { FormState } from "@/lib/forms";
import { cn } from "@/lib/utils";

// one yes/no question per pooled job; the order is the case's own shuffled order
const RatingForm = ({ caseId, pool, saved }: { caseId: number, pool: PoolJob[], saved: Record<number, 0 | 1> }) => {
    const [state, formAction] = useFormState(saveRatingsAction.bind(null, caseId), {} as FormState);
    const value = (jobId: number) => state.values?.[`relevant:${jobId}`] ?? (saved[jobId] === undefined ? undefined : String(saved[jobId]));
    return (
        <form action={formAction} className="space-y-3" noValidate>
            <FormMessage message={state.message} />
            <ol className="space-y-3">
                {pool.map((job, i) => {
                    const error = state.errors?.[`relevant:${job.jobId}`]?.[0];
                    return (
                        <li key={job.jobId}>
                            <fieldset className={cn("rounded-2xl border bg-card p-4", error && "border-destructive")}
                                aria-describedby={error ? `relevant-${job.jobId}-error` : undefined}>
                                <legend className="sr-only">Job {i + 1}: {job.title}. Relevant for this graduate?</legend>
                                <p className="text-xs font-medium text-muted-foreground">Job {i + 1} of {pool.length}</p>
                                <h3 className="font-semibold">{job.title}</h3>
                                <p className="text-sm text-muted-foreground">{job.orgName} · {job.careerArea} · {job.type} · {job.place}</p>
                                <p className="mt-2 text-sm">{job.requirements}</p>
                                <div className="mt-3 flex flex-wrap items-center gap-2">
                                    <span className="text-sm font-medium">Relevant for this graduate?</span>
                                    {([["1", "Yes"], ["0", "No"]] as const).map(([v, label]) => (
                                        <label key={v} className="flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-secondary">
                                            <input type="radio" name={`relevant:${job.jobId}`} value={v} defaultChecked={value(job.jobId) === v} className="accent-[hsl(var(--primary))]" />
                                            {label}
                                        </label>
                                    ))}
                                </div>
                                {error && <p id={`relevant-${job.jobId}-error`} className="mt-2 text-xs font-medium text-destructive">{error}</p>}
                            </fieldset>
                        </li>
                    );
                })}
            </ol>
            <SubmitButton pendingText="Saving…">Save ratings</SubmitButton>
        </form>
    );
}

export default RatingForm;
