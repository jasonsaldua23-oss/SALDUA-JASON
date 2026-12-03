"use client";
import { useFormState } from "react-dom";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { TextAreaField } from "@/components/forms/fields";
import { submitFeedbackAction } from "@/lib/actions/evaluation";
import { FEEDBACK_QUESTIONS, LIKERT } from "@/lib/evaluation";
import type { FormState } from "@/lib/forms";
import { cn } from "@/lib/utils";

// the evaluation questionnaire: six statements from strongly disagree (1) to strongly agree (4), sent once
const FeedbackForm = () => {
    const [state, formAction] = useFormState(submitFeedbackAction, {} as FormState);
    return (
        <form action={formAction} className="space-y-4" noValidate>
            <FormMessage message={state.message} />
            {FEEDBACK_QUESTIONS.map((question, i) => {
                const name = `q${i + 1}`;
                const error = state.errors?.[name]?.[0];
                return (
                    <div key={name} className={cn("rounded-2xl border p-4", error && "border-destructive")}>
                        <fieldset className="space-y-2" aria-describedby={error ? `${name}-error` : undefined}>
                            <legend className="mb-2 text-sm font-medium">{i + 1}. {question}</legend>
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                {Object.entries(LIKERT).map(([value, label]) => (
                                    <label key={value} className="flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm has-[:checked]:border-primary has-[:checked]:bg-secondary">
                                        <input type="radio" name={name} value={value} defaultChecked={state.values?.[name] === value} className="shrink-0 accent-[hsl(var(--primary))]" />
                                        {label}
                                    </label>
                                ))}
                            </div>
                            {error && <p id={`${name}-error`} className="text-xs font-medium text-destructive">{error}</p>}
                        </fieldset>
                    </div>
                );
            })}
            <TextAreaField id="comment" label="Anything else you want to tell us? (optional)" rows={4} maxLength={1000}
                defaultValue={state.values?.comment} errors={state.errors?.comment} />
            <SubmitButton pendingText="Sending…">Send my answers</SubmitButton>
        </form>
    );
}

export default FeedbackForm;
