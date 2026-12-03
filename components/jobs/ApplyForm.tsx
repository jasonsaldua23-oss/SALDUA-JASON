"use client";
import { useFormState } from "react-dom";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { TextAreaField } from "@/components/forms/fields";
import { applyAction } from "@/lib/actions/jobs";
import type { FormState } from "@/lib/forms";

const ApplyForm = ({ jobId, orgName }: { jobId: number, orgName: string }) => {
    const [state, formAction] = useFormState(applyAction.bind(null, jobId), {} as FormState);
    const e = state.errors ?? {};
    return (
        <form action={formAction} className="space-y-4" noValidate>
            <FormMessage message={state.message} />
            <TextAreaField id="note" label={`A note to ${orgName} (optional)`} rows={4} maxLength={1000} defaultValue={state.values?.note} errors={e.note}
                hint="Why you are interested, and when you can start." />
            <div className="space-y-1">
                <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" name="consent" className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]"
                        aria-invalid={e.consent ? true : undefined} aria-describedby={e.consent ? "consent-error" : undefined} />
                    <span>I agree to share the details shown above with {orgName}. They will keep this copy even if I change my profile later.</span>
                </label>
                {e.consent && <p id="consent-error" className="text-xs font-medium text-destructive">{e.consent[0]}</p>}
            </div>
            <SubmitButton pendingText="Sending…">Send application</SubmitButton>
        </form>
    );
}

export default ApplyForm;
