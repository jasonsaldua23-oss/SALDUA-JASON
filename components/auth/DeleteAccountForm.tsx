"use client";
import { useFormState } from "react-dom";
import FormField, { describedByFor, inputClass } from "@/components/forms/FormField";
import FormMessage from "@/components/forms/FormMessage";
import PasswordInput from "@/components/forms/PasswordInput";
import SubmitButton from "@/components/forms/SubmitButton";
import { deleteAccountAction } from "@/lib/actions/auth";
import type { FormState } from "@/lib/forms";

// deleting an account needs the password and the word DELETE, so it cannot happen by accident
const DeleteAccountForm = ({ role }: { role: string }) => {
    const [state, formAction] = useFormState(deleteAccountAction, {} as FormState);
    const e = state.errors ?? {};
    return (
        <form action={formAction} className="space-y-3" noValidate>
            <FormMessage message={state.message} />
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                <li>Your profile, posts, comments, connections, messages, applications, plans, mentorships, survey answers and files are removed for good.</li>
                {role === "employer" && <li>Your jobs and the applications sent to them are removed too.</li>}
                <li>Security records in the audit log (for example sign-ins) are kept, as the privacy notice explains.</li>
            </ul>
            <FormField id="delete-password" label="Your password" errors={e.password}>
                <PasswordInput id="delete-password" name="password" autoComplete="current-password" invalid={!!e.password} describedBy={describedByFor("delete-password", e.password)} />
            </FormField>
            <FormField id="delete-confirm" label="Type DELETE to confirm" errors={e.confirm}>
                <input id="delete-confirm" name="confirm" autoComplete="off" className={inputClass} aria-invalid={e.confirm ? true : undefined}
                    aria-describedby={describedByFor("delete-confirm", e.confirm)} />
            </FormField>
            <SubmitButton variant="destructive" pendingText="Deleting…">Delete my account</SubmitButton>
        </form>
    );
}

export default DeleteAccountForm;
