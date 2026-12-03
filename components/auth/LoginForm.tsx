"use client";
import Link from "next/link";
import { useFormState } from "react-dom";
import FormField, { describedByFor } from "@/components/forms/FormField";
import FormMessage from "@/components/forms/FormMessage";
import PasswordInput from "@/components/forms/PasswordInput";
import SubmitButton from "@/components/forms/SubmitButton";
import { loginAction } from "@/lib/actions/auth";
import type { FormState } from "@/lib/forms";

const LoginForm = ({ next, notice }: { next?: string, notice?: string }) => {
    const [state, formAction] = useFormState(loginAction, {} as FormState);
    const v = state.values ?? {};
    const e = state.errors ?? {};

    return (
        <form action={formAction} className="space-y-4" noValidate>
            {state.message ? <FormMessage message={state.message} /> : <FormMessage message={notice} ok />}
            {next && <input type="hidden" name="next" value={next} />}

            <FormField id="email" label="Email" type="email" autoComplete="email" defaultValue={v.email} errors={e.email} required autoFocus />
            <FormField id="password" label="Password" errors={e.password}>
                <PasswordInput id="password" autoComplete="current-password" required invalid={!!e.password}
                    describedBy={describedByFor("password", e.password)} />
            </FormField>
            <Link href="/forgot-password" className="inline-block text-sm font-medium text-primary underline-offset-2 hover:underline">
                Forgot password?
            </Link>
            <SubmitButton className="w-full" pendingText="Signing in…">Sign in</SubmitButton>
        </form>
    );
}

export default LoginForm;
