"use client";
import { useFormState } from "react-dom";
import { CircleCheck, CircleX, Lightbulb } from "lucide-react";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { submitUnderstandingCheckAction, type CheckState } from "@/lib/actions/evaluation";
import type { MatchStatus } from "@/lib/matching";
import { cn } from "@/lib/utils";

const STATUS_WORDS: Record<MatchStatus, string> = { met: "Met", unmet: "Not met", unknown: "Unknown" };

type Result = { key: string, label: string, answer: MatchStatus, actual: MatchStatus, correct: boolean };

const Results = ({ results }: { results: Result[] }) => {
    const right = results.filter((r) => r.correct).length;
    return (
        <div role="status" className="space-y-2">
            <p className="text-sm font-medium">{right} of {results.length} right. Thank you for helping evaluate Skillbridge.</p>
            <ul className="space-y-1.5 text-sm">
                {results.map((r) => (
                    <li key={r.key} className="flex items-start gap-2">
                        {r.correct
                            ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-met" aria-hidden="true" />
                            : <CircleX className="mt-0.5 h-4 w-4 shrink-0 text-unmet" aria-hidden="true" />}
                        <span>
                            <span className="font-medium">{r.label}</span>: you said {STATUS_WORDS[r.answer].toLowerCase()}
                            {r.correct ? "." : `; the explanation says ${STATUS_WORDS[r.actual].toLowerCase()}.`}
                        </span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

// Part of the evaluation (objective 7): after reading "Why this match", a graduate who agreed to take part says whether
// a few of the requirements are met, not met or unknown. The answer is compared with the explanation, once per job.
const UnderstandingCheck = ({ jobId, questions, answered }: { jobId: number, questions: { key: string, label: string }[], answered: Result[] }) => {
    const [state, formAction] = useFormState(submitUnderstandingCheckAction.bind(null, jobId), {} as CheckState);
    const results = state.results ?? (answered.length ? answered : undefined);

    return (
        <section aria-labelledby={`check-${jobId}`} className="rounded-2xl border bg-card p-5">
            <h2 id={`check-${jobId}`} className="flex items-center gap-2 font-semibold"><Lightbulb className="h-4 w-4 text-primary" aria-hidden="true" />Check your understanding</h2>
            <p className="mb-3 mt-0.5 text-sm text-muted-foreground">
                Part of the Skillbridge evaluation you joined. Using the explanation above, is each requirement met, not met, or unknown?
            </p>
            {results ? <Results results={results} /> : (
                <form action={formAction} className="space-y-3" noValidate>
                    <FormMessage message={state.message} />
                    {questions.map((question) => {
                        const name = `answer:${question.key}`;
                        const error = state.errors?.[name]?.[0];
                        return (
                            <fieldset key={question.key} className={cn("space-y-1.5", error && "rounded-md ring-1 ring-destructive ring-offset-4 ring-offset-card")}>
                                <legend className="text-sm font-medium">{question.label}</legend>
                                <div className="flex flex-wrap gap-2">
                                    {(Object.keys(STATUS_WORDS) as MatchStatus[]).map((status) => (
                                        <label key={status} className="flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-secondary">
                                            <input type="radio" name={name} value={status} defaultChecked={state.values?.[name] === status} className="accent-[hsl(var(--primary))]" />
                                            {STATUS_WORDS[status]}
                                        </label>
                                    ))}
                                </div>
                                {error && <p className="text-xs font-medium text-destructive">{error}</p>}
                            </fieldset>
                        );
                    })}
                    <SubmitButton size="sm" pendingText="Checking…">Check my answers</SubmitButton>
                </form>
            )}
        </section>
    );
}

export default UnderstandingCheck;
