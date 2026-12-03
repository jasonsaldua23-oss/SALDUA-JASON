"use client";
import { useFormState } from "react-dom";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { resendVerificationAction } from "@/lib/actions/auth";
import type { FormState } from "@/lib/forms";

const ResendVerificationForm = () => {
    const [state, formAction] = useFormState(resendVerificationAction, {} as FormState);

    return (
        <form action={formAction} className="space-y-3">
            <FormMessage message={state.message} ok={state.ok} />
            <SubmitButton variant="outline" className="w-full" pendingText="Sending…">Send the link again</SubmitButton>
        </form>
    );
}

export default ResendVerificationForm;
