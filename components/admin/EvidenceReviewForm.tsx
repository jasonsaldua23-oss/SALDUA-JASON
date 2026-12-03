"use client";
import { useState } from "react";
import FormField from "@/components/forms/FormField";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { useSaveForm } from "@/components/forms/useSaveForm";
import { reviewEvidenceAction } from "@/lib/actions/evidence";
import type { FormState } from "@/lib/forms";

// approve a proof, or return it with a note saying what to fix
const EvidenceReviewForm = ({ certificationId, label }: { certificationId: number, label: string }) => {
    const [decision, setDecision] = useState<"approved" | "returned">("approved");
    const [note, setNote] = useState("");
    const decide = (state: FormState, formData: FormData) =>
        reviewEvidenceAction(certificationId, formData.get("decision") === "approved" ? "approved" : "returned", state, formData);
    const [state, formAction] = useSaveForm(decide);
    return (
        <form action={formAction} className="space-y-3" noValidate>
            {!state.ok && <FormMessage message={state.message} />}
            <fieldset className="space-y-1.5">
                <legend className="text-sm font-medium">Decision for {label}</legend>
                <div className="flex flex-wrap gap-2">
                    {([["approved", "Approve: it matches the details"], ["returned", "Return with a note"]] as const).map(([value, text]) => (
                        <label key={value} className="flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-secondary">
                            <input type="radio" name="decision" value={value} checked={decision === value} onChange={() => setDecision(value)} className="accent-[hsl(var(--primary))]" />{text}
                        </label>
                    ))}
                </div>
            </fieldset>
            <FormField id={`note-${certificationId}`} name="note" label="Note to the graduate (needed when returning)" maxLength={300}
                value={note} onChange={(event) => setNote(event.target.value)} errors={state.errors?.note}
                placeholder="e.g. The licence number on the photo does not match" />
            <SubmitButton size="sm" pendingText="Saving…">Save decision</SubmitButton>
        </form>
    );
}

export default EvidenceReviewForm;
