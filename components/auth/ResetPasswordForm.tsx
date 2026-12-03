"use client";
import { useFormState } from "react-dom";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { resetPasswordAction } from "@/lib/actions/auth";
import type { FormState } from "@/lib/forms";
import NewPasswordFields from "./NewPasswordFields";

const ResetPasswordForm = ({ token }: { token: string }) => {
    const [state, formAction] = useFormState(resetPasswordAction.bind(null, token), {} as FormState);

    return (
        <form action={formAction} className="space-y-4" noValidate>
            <FormMessage message={state.message} ok={state.ok} />
            <NewPasswordFields errors={state.errors} />
            <SubmitButton className="w-full" pendingText="Saving…">Save new password</SubmitButton>
        </form>
    );
}

export default ResetPasswordForm;
