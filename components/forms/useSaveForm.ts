"use client";
import { useEffect, useRef } from "react";
import { useFormState } from "react-dom";
import { toast } from "sonner";
import type { FormState } from "@/lib/forms";

// useFormState plus "when it worked": shows the confirmation and runs onSaved (e.g. closing a dialog).
// The confirmation is shown as soon as the action answers, because the page refresh that follows often replaces
// the form itself (an Accept button becomes "Active"), and an effect in a form that is gone would never run.
export const useSaveForm = <Payload,>(
    action: (state: FormState, payload: Payload) => Promise<FormState>,
    onSaved?: () => void,
) => {
    const confirmed = async (state: FormState, payload: Payload) => {
        const result = await action(state, payload);
        // an action that redirects resolves without a result
        if (result?.ok && result.message) toast.success(result.message);
        return result ?? state;
    };
    const [state, formAction] = useFormState(confirmed, {} as FormState);
    const onSavedRef = useRef(onSaved);
    onSavedRef.current = onSaved;

    useEffect(() => {
        if (state.ok) onSavedRef.current?.();
    }, [state]);

    return [state, formAction] as const;
}
