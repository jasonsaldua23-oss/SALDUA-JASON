"use client";

import { useEffect, useRef } from "react";
import { useFormState } from "react-dom";
import FormField, { describedByFor } from "@/components/forms/FormField";
import FormMessage from "@/components/forms/FormMessage";
import PasswordInput from "@/components/forms/PasswordInput";
import SubmitButton from "@/components/forms/SubmitButton";
import { setTwoFactorAction } from "@/lib/actions/auth";
import type { FormState } from "@/lib/forms";

const TwoFactorToggleForm = ({ enabled }: { enabled: boolean }) => {
    const [disableState, disableAction] = useFormState(setTwoFactorAction.bind(null, false), {} as FormState);
    const [enableState, enableAction] = useFormState(setTwoFactorAction.bind(null, true), {} as FormState);
    const disableFormRef = useRef<HTMLFormElement>(null);

    useEffect(() => {
        if (disableState.ok) disableFormRef.current?.reset();
    }, [disableState]);

    if (!enabled) {
        return (
            <form action={enableAction} className="space-y-3">
                <FormMessage message={enableState.message} ok={enableState.ok} />
                <SubmitButton pendingText="Turning on…">Turn on two-step sign-in</SubmitButton>
            </form>
        );
    }

    const e = disableState.errors ?? {};

    return (
        <details className="rounded-xl border p-4">
            <summary className="cursor-pointer font-medium">Turn off two-step sign-in</summary>
            <form ref={disableFormRef} action={disableAction} className="mt-3 max-w-md space-y-3" noValidate>
                <p className="text-xs text-muted-foreground">
                    Enter your current password to confirm. Turning this off lets you sign in with your password alone.
                </p>
                <FormMessage message={disableState.message} ok={disableState.ok} />
                <FormField id="twoFactorPassword" label="Current password" errors={e.currentPassword}>
                    <PasswordInput
                        id="twoFactorPassword"
                        name="currentPassword"
                        autoComplete="current-password"
                        required
                        invalid={!!e.currentPassword}
                        describedBy={describedByFor("twoFactorPassword", e.currentPassword)}
                    />
                </FormField>
                <SubmitButton variant="outline" pendingText="Turning off…">Confirm and turn off</SubmitButton>
            </form>
        </details>
    );
}

export default TwoFactorToggleForm;
