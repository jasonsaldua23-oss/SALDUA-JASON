"use client";
import { useFormState } from "react-dom";
import FormField from "@/components/forms/FormField";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { resendSignInCodeAction, verifySignInCodeAction } from "@/lib/actions/auth";
import type { FormState } from "@/lib/forms";

// step 2 of signing in: the emailed code, with the choice to trust this device
const SignInCodeForm = ({ trustDays }: { trustDays: number }) => {
    const [state, formAction] = useFormState(verifySignInCodeAction, {} as FormState);
    const [resent, resendAction] = useFormState(resendSignInCodeAction, {} as FormState);
    const e = state.errors ?? {};

    return (
        <div className="space-y-4">
            <form action={formAction} className="space-y-4" noValidate>
                <FormMessage message={resent.message} ok={resent.ok} />
                <FormField id="code" label="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={7}
                    errors={e.code} required autoFocus className="max-w-[12rem]" />
                <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" name="trust" className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]" />
                    <span>Trust this device for {trustDays} days. Don&apos;t tick this on a shared or public computer.</span>
                </label>
                <SubmitButton className="w-full" pendingText="Checking…">Confirm</SubmitButton>
            </form>
            <form action={resendAction}>
                <SubmitButton variant="outline" className="w-full" pendingText="Sending…">Send a new code</SubmitButton>
            </form>
        </div>
    );
}

export default SignInCodeForm;
