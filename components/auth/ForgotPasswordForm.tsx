"use client";
import { useFormState } from "react-dom";
import FormField from "@/components/forms/FormField";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { forgotPasswordAction } from "@/lib/actions/auth";
import type { FormState } from "@/lib/forms";

const ForgotPasswordForm = () => {
    const [state, formAction] = useFormState(forgotPasswordAction, {} as FormState);

    return (
        <form action={formAction} className="space-y-4" noValidate>
            <FormMessage message={state.message} ok={state.ok} />
            <FormField id="email" label="Email" type="email" autoComplete="email" defaultValue={state.values?.email}
                errors={state.errors?.email} required autoFocus />
            <SubmitButton className="w-full" pendingText="Sending…">Send reset link</SubmitButton>
        </form>
    );
}

export default ForgotPasswordForm;
