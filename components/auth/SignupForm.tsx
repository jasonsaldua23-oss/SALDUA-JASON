"use client";
import Link from "next/link";
import { useFormState } from "react-dom";
import { BriefcaseBusiness, GraduationCap } from "lucide-react";
import FormField, { describedByFor } from "@/components/forms/FormField";
import FormMessage from "@/components/forms/FormMessage";
import PasswordInput from "@/components/forms/PasswordInput";
import SubmitButton from "@/components/forms/SubmitButton";
import { signupAction } from "@/lib/actions/auth";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/policy";
import type { FormState } from "@/lib/forms";
import { cn } from "@/lib/utils";

const roles = [
    { value: "alumni", label: "Graduate", description: "I finished a degree or diploma, in any field", icon: GraduationCap },
    { value: "employer", label: "Employer", description: "I hire for an organization", icon: BriefcaseBusiness },
];

const SignupForm = () => {
    const [state, formAction] = useFormState(signupAction, {} as FormState);
    const v = state.values ?? {};
    const e = state.errors ?? {};
    const passwordHint = `At least ${PASSWORD_MIN_LENGTH} characters, with a letter and a number.`;

    return (
        <form action={formAction} className="space-y-5" noValidate>
            <FormMessage message={state.message} ok={state.ok} />

            <fieldset aria-describedby={e.role ? "role-error" : undefined}>
                <legend className="mb-2 text-sm font-medium">I am joining as</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                    {roles.map(({ value, label, description, icon: Icon }) => (
                        <label key={value} className={cn(
                            "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors hover:bg-accent sm:flex-col sm:gap-1.5",
                            "has-[:checked]:border-primary has-[:checked]:bg-secondary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
                        )}>
                            <input type="radio" name="role" value={value} defaultChecked={v.role === value} className="sr-only" />
                            <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                            <span>
                                <span className="block text-sm font-semibold">{label}</span>
                                <span className="block text-xs text-muted-foreground">{description}</span>
                            </span>
                        </label>
                    ))}
                </div>
                {e.role && <p id="role-error" className="mt-1.5 text-xs font-medium text-destructive">{e.role[0]}</p>}
            </fieldset>

            <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="firstName" label="First name" autoComplete="given-name" defaultValue={v.firstName} errors={e.firstName} required />
                <FormField id="lastName" label="Last name" autoComplete="family-name" defaultValue={v.lastName} errors={e.lastName} required />
            </div>
            <FormField id="email" label="Email" type="email" autoComplete="email" defaultValue={v.email} errors={e.email} required
                hint="Alumni: an email you will keep using after school, so career services can reach you." />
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

            <SubmitButton className="w-full" pendingText="Creating your account…">Agree and join</SubmitButton>
        </form>
    );
}

export default SignupForm;
