"use client";
import { useRef } from "react";
import FormField, { inputClass } from "@/components/forms/FormField";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { useSaveForm } from "@/components/forms/useSaveForm";
import { createStaffAction } from "@/lib/actions/admin";

// Career services adds faculty and research reviewers here; the person gets an emailed link to choose a password.
const StaffAccountForm = () => {
    const formRef = useRef<HTMLFormElement>(null);
    const [state, formAction] = useSaveForm(createStaffAction, () => formRef.current?.reset());
    const e = state.errors ?? {};
    const v = (key: string) => (state.ok ? undefined : state.values?.[key]);
    return (
        <form ref={formRef} action={formAction} className="space-y-3" noValidate>
            {!state.ok && <FormMessage message={state.message} />}
            <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="staff-firstName" name="firstName" label="First name" autoComplete="off" defaultValue={v("firstName")} errors={e.firstName} maxLength={60} />
                <FormField id="staff-lastName" name="lastName" label="Last name" autoComplete="off" defaultValue={v("lastName")} errors={e.lastName} maxLength={60} />
                <FormField id="staff-email" name="email" label="Email" type="email" autoComplete="off" defaultValue={v("email")} errors={e.email} maxLength={254} />
                <FormField id="staff-role" label="Kind of account" errors={e.role}
                    hint="Faculty read outcome reports. Reviewers rate evaluation cases and see nothing else.">
                    <select id="staff-role" name="role" defaultValue={v("role") ?? "faculty"} className={inputClass}
                        aria-describedby="staff-role-hint">
                        <option value="faculty">Faculty</option>
                        <option value="reviewer">Research reviewer</option>
                    </select>
                </FormField>
            </div>
            <SubmitButton pendingText="Adding…">Add and email a password link</SubmitButton>
        </form>
    );
}

export default StaffAccountForm;
