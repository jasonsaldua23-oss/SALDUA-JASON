"use client";
import { useState } from "react";
import { useFormState } from "react-dom";
import { describedByFor, inputClass } from "@/components/forms/FormField";
import { cn } from "@/lib/utils";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { Button } from "@/components/ui/button";
import { approveUserAction, rejectUserAction } from "@/lib/actions/admin";
import type { FormState } from "@/lib/forms";

// Verify, or send back with a note saying what to correct
const VerificationActions = ({ userId, name }: { userId: number, name: string }) => {
    const [approveState, approve] = useFormState(approveUserAction, {} as FormState);
    const [rejectState, reject] = useFormState(rejectUserAction, {} as FormState);
    const [rejecting, setRejecting] = useState(false);
    const reasonId = `reason-${userId}`;
    const reasonErrors = rejectState.errors?.reason;

    return (
        <div className="space-y-3">
            <FormMessage message={approveState.message ?? rejectState.message} ok={approveState.ok ?? rejectState.ok} />
            {!rejecting ? (
                <div className="flex flex-wrap gap-2">
                    <form action={approve}>
                        <input type="hidden" name="userId" value={userId} />
                        <SubmitButton size="sm" pendingText="Verifying…" aria-label={`Verify ${name}`}>Verify</SubmitButton>
                    </form>
                    <Button type="button" size="sm" variant="outline" onClick={() => setRejecting(true)} aria-label={`Send back ${name}`}>
                        Send back
                    </Button>
                </div>
            ) : (
                <form action={reject} className="space-y-2">
                    <input type="hidden" name="userId" value={userId} />
                    <label htmlFor={reasonId} className="block text-sm font-medium">What should {name} correct?</label>
                    <textarea id={reasonId} name="reason" rows={2} maxLength={300} defaultValue={rejectState.values?.reason}
                        className={cn(inputClass, "h-auto")} aria-invalid={reasonErrors ? true : undefined}
                        aria-describedby={describedByFor(reasonId, reasonErrors)} autoFocus />
                    {reasonErrors && <p id={`${reasonId}-error`} className="text-xs font-medium text-destructive">{reasonErrors[0]}</p>}
                    <div className="flex gap-2">
                        <SubmitButton size="sm" variant="destructive" pendingText="Sending…">Send back</SubmitButton>
                        <Button type="button" size="sm" variant="ghost" onClick={() => setRejecting(false)}>Cancel</Button>
                    </div>
                </form>
            )}
        </div>
    );
}

export default VerificationActions;
