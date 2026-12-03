"use client";
import { useRef } from "react";
import FormField from "@/components/forms/FormField";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { TextAreaField } from "@/components/forms/fields";
import { useSaveForm } from "@/components/forms/useSaveForm";
import { inviteEmployerAction } from "@/lib/actions/invites";

const InviteEmployerForm = () => {
    const formRef = useRef<HTMLFormElement>(null);
    const [state, formAction] = useSaveForm(inviteEmployerAction, () => formRef.current?.reset());
    const e = state.errors ?? {};
    const v = (key: string) => (state.ok ? undefined : state.values?.[key]);
    return (
        <form ref={formRef} action={formAction} className="space-y-4" noValidate>
            {!state.ok && <FormMessage message={state.message} />}
            <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="orgName" label="Organization" autoComplete="off" defaultValue={v("orgName")} errors={e.orgName} maxLength={150} />
                <FormField id="email" label="Contact's email" type="email" autoComplete="off" defaultValue={v("email")} errors={e.email} maxLength={254}
                    hint="The person who will manage the employer account." />
            </div>
            <TextAreaField id="message" label="Personal note (optional)" rows={3} maxLength={500} defaultValue={v("message")} errors={e.message}
                placeholder="e.g. Thank you for joining our job fair. Our graduates would love to see your openings here." />
            <SubmitButton pendingText="Sending…">Send invitation</SubmitButton>
        </form>
    );
}

export default InviteEmployerForm;
