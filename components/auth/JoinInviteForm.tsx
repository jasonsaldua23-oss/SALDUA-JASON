"use client";
import Link from "next/link";
import { useFormState } from "react-dom";
import FormField, { describedByFor, inputClass } from "@/components/forms/FormField";
import FormMessage from "@/components/forms/FormMessage";
import PasswordInput from "@/components/forms/PasswordInput";
import SubmitButton from "@/components/forms/SubmitButton";
import { joinFromInviteAction } from "@/lib/actions/invites";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/policy";
import type { FormState } from "@/lib/forms";

// an invited employer's sign-up: the email is the invited one and cannot be changed
const JoinInviteForm = ({ token, email }: { token: string, email: string }) => {
    const [state, formAction] = useFormState(joinFromInviteAction.bind(null, token), {} as FormState);
    const v = state.values ?? {};
    const e = state.errors ?? {};
    const passwordHint = `At least ${PASSWORD_MIN_LENGTH} characters, with a letter and a number.`;
    return (
        <form action={formAction} className="space-y-5" noValidate>
            <FormMessage message={state.message} ok={state.ok} />
            <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="firstName" label="First name" autoComplete="given-name" defaultValue={v.firstName} errors={e.firstName} required />
                <FormField id="lastName" label="Last name" autoComplete="family-name" defaultValue={v.lastName} errors={e.lastName} required />
            </div>
            <FormField id="invited-email" label="Email" hint="The address career services invited. You will sign in with it.">
                <input id="invited-email" value={email} readOnly className={inputClass} aria-describedby="invited-email-hint" />
            </FormField>
            <FormField id="password" label="Password" errors={e.password} hint={passwordHint}>
                <PasswordInput id="password" autoComplete="new-password" required invalid={!!e.password}
                    describedBy={describedByFor("password", e.password, passwordHint)} />
            </FormField>
            <div className="space-y-1.5">
                <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" name="consent" defaultChecked={v.consent === "on"} className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]"
                        aria-invalid={e.consent ? true : undefined} aria-describedby={e.consent ? "consent-error" : undefined} />
                    <span>
                        I agree that Skillbridge may use my details as described in the{" "}
                        <Link href="/privacy" className="font-medium text-primary underline-offset-2 hover:underline" target="_blank">privacy notice</Link>.
                    </span>
                </label>
                {e.consent && <p id="consent-error" className="text-xs font-medium text-destructive">{e.consent[0]}</p>}
            </div>
            <SubmitButton className="w-full" pendingText="Creating your account…">Agree and create the account</SubmitButton>
        </form>
    );
}

export default JoinInviteForm;
