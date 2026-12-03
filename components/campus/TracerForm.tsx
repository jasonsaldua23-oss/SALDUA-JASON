"use client";
import { useState } from "react";
import { inputClass } from "@/components/forms/FormField";
import { cn } from "@/lib/utils";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { useSaveForm } from "@/components/forms/useSaveForm";
import { saveTracerAction } from "@/lib/actions/campus";
import { TRACER_QUESTIONS, applies, type TracerAnswers, type TracerQuestion } from "@/lib/tracer";

const submittedValue = (values: Record<string, string> | undefined, key: string, multi: boolean) => {
    if (!values || !(key in values)) return undefined;
    const raw = values[key];
    if (!multi) return raw;
    if (raw.startsWith("[")) {
        try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) return parsed.map(String);
        } catch { /* fall through to single value */ }
    }
    return raw ? [raw] : [];
};

// The survey; follow-up questions appear or disappear with the answer to "Are you presently employed?"
const TracerForm = ({ initial }: { initial: TracerAnswers }) => {
    const [state, formAction] = useSaveForm(saveTracerAction);
    const [employed, setEmployed] = useState(String(initial.employed ?? ""));
    const e = state.errors ?? {};
    const visible = TRACER_QUESTIONS.filter((question) => applies(question, { employed }));
    // Bump key when validation returns preserved values so uncontrolled inputs remount with the submitted values
    const formKey = state.values ? JSON.stringify(state.values) : "initial";

    const field = (question: TracerQuestion, n: number) => {
        const id = `tracer-${question.key}`;
        const error = e[question.key]?.[0];
        const describedBy = error ? `${id}-error` : undefined;
        const label = <>{n}. {question.label}{question.optional && <span className="font-normal text-muted-foreground"> (optional)</span>}</>;
        const multi = question.type === "multi";
        const currentValue = state.values ? submittedValue(state.values, question.key, multi) : initial[question.key];

        let control: React.ReactNode;
        if (question.type === "choice" || question.type === "multi") {
            control = (
                <fieldset aria-describedby={describedBy} aria-invalid={error ? true : undefined}>
                    <legend className="mb-2 text-sm font-medium">{label}</legend>
                    <div className="grid gap-1.5 sm:grid-cols-2">
                        {question.options!.map((option) => (
                            <label key={option} className="flex items-start gap-2 text-sm">
                                {question.key === "employed" ? (
                                    <input type="radio" name={question.key} value={option} className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]"
                                        checked={employed === option} onChange={(event) => setEmployed(event.target.value)} />
                                ) : (
                                    <input type={multi ? "checkbox" : "radio"} name={question.key} value={option} className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]"
                                        defaultChecked={multi ? ([] as string[]).concat(currentValue ?? []).includes(option) : currentValue === option} />
                                )}
                                {option}
                            </label>
                        ))}
                    </div>
                </fieldset>
            );
        } else {
            control = (
                <>
                    <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
                    {question.type === "textarea"
                        ? <textarea id={id} name={question.key} rows={4} maxLength={2000} defaultValue={String(currentValue ?? "")} className={cn(inputClass, "h-auto")}
                            aria-invalid={error ? true : undefined} aria-describedby={describedBy} />
                        : <input id={id} name={question.key} type={question.type === "url" ? "url" : "text"} maxLength={255} defaultValue={String(currentValue ?? "")}
                            className={inputClass} aria-invalid={error ? true : undefined} aria-describedby={describedBy}
                            placeholder={question.type === "url" ? "https://www.facebook.com/your.name" : undefined} />}
                </>
            );
        }
        return (
            <div key={`${question.key}:${formKey}`} className="rounded-md border p-4">
                {control}
                {error && <p id={`${id}-error`} className="mt-1.5 text-xs font-medium text-destructive">{error}</p>}
            </div>
        );
    };

    return (
        <form action={formAction} className="space-y-3" noValidate>
            {!state.ok && <FormMessage message={state.message} />}
            {visible.map((question, i) => field(question, i + 1))}
            <SubmitButton pendingText="Saving…">Save my answers</SubmitButton>
        </form>
    );
}

export default TracerForm;
