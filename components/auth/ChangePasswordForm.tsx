"use client";
import { useEffect, useRef } from "react";
import { useFormState } from "react-dom";
import FormField, { describedByFor } from "@/components/forms/FormField";
import FormMessage from "@/components/forms/FormMessage";
import PasswordInput from "@/components/forms/PasswordInput";
import SubmitButton from "@/components/forms/SubmitButton";
import { changePasswordAction } from "@/lib/actions/auth";
import type { FormState } from "@/lib/forms";
import NewPasswordFields from "./NewPasswordFields";

const ChangePasswordForm = () => {
    const [state, formAction] = useFormState(changePasswordAction, {} as FormState);
    const formRef = useRef<HTMLFormElement>(null);
    const e = state.errors ?? {};

    // clear the boxes once the change worked
    useEffect(() => {
        if (state.ok) formRef.current?.reset();
    }, [state]);

    return (
        <form ref={formRef} action={formAction} className="space-y-4" noValidate>
            <FormMessage message={state.message} ok={state.ok} />
            <FormField id="currentPassword" label="Current password" errors={e.currentPassword}>
                <PasswordInput id="currentPassword" autoComplete="current-password" required invalid={!!e.currentPassword}
                    describedBy={describedByFor("currentPassword", e.currentPassword)} />
            </FormField>
            <NewPasswordFields errors={e} />
            <SubmitButton pendingText="Saving…">Change password</SubmitButton>
        </form>
    );
}

export default ChangePasswordForm;
