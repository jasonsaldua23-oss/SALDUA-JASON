"use client";

import { useEffect, useState } from "react";
import { useFormState } from "react-dom";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { saveTwoFactorPolicyAction } from "@/lib/actions/admin";
import type { TwoFactorPolicy } from "@/lib/auth/two-factor";
import type { FormState } from "@/lib/forms";

const OPTIONS: readonly { value: TwoFactorPolicy, title: string, description: string }[] = [
    {
        value: "required",
        title: "Required for everyone",
        description: "Every account must enter a 6-digit emailed sign-in code on untrusted devices.",
    },
    {
        value: "optional",
        title: "Optional (members choose)",
        description: "Members can turn two-step sign-in on or off for their own account in Settings.",
    },
    {
        value: "off",
        title: "Off for everyone",
        description: "Accounts sign in with email and password only; no sign-in codes are emailed.",
    },
];

const TwoFactorPolicyForm = ({ currentPolicy }: { currentPolicy: TwoFactorPolicy }) => {
    const [policy, setPolicy] = useState<TwoFactorPolicy>(currentPolicy);
    const [state, formAction] = useFormState(saveTwoFactorPolicyAction, {} as FormState);

    useEffect(() => {
        setPolicy(currentPolicy);
    }, [currentPolicy]);

    return (
        <form action={formAction} className="space-y-4">
            <FormMessage message={state.message} ok={state.ok} />
            <fieldset className="space-y-2">
                <legend className="sr-only">Two-step sign-in policy</legend>
                {OPTIONS.map((option) => (
                    <label
                        key={option.value}
                        className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm transition-colors hover:bg-muted/40"
                    >
                        <input
                            type="radio"
                            name="policy"
                            value={option.value}
                            checked={policy === option.value}
                            onChange={() => setPolicy(option.value)}
                            className="mt-1 h-4 w-4 accent-primary"
                        />
                        <span className="min-w-0">
                            <span className="block font-medium">{option.title}</span>
                            <span className="mt-0.5 block text-xs text-muted-foreground">{option.description}</span>
                        </span>
                    </label>
                ))}
            </fieldset>
            <SubmitButton pendingText="Saving…">Save two-step sign-in policy</SubmitButton>
        </form>
    );
}

export default TwoFactorPolicyForm;
