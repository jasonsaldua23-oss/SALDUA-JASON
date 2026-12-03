"use client";
import { useState } from "react";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { useSaveForm } from "@/components/forms/useSaveForm";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/forms";

// two steps, so nothing is removed by one stray click
const DeleteButton = ({ action, label, onDeleted }: {
    action: (state: FormState) => Promise<FormState>,
    label: string,
    onDeleted?: () => void,
}) => {
    const [confirming, setConfirming] = useState(false);
    const [state, formAction] = useSaveForm(action, onDeleted);

    if (!confirming) {
        return <Button type="button" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setConfirming(true)}>{label}</Button>;
    }
    return (
        <form action={formAction} className="flex flex-wrap items-center gap-2">
            <FormMessage message={state.ok ? undefined : state.message} className="w-full" />
            <span className="text-sm">Remove it for good?</span>
            <SubmitButton size="sm" variant="destructive" pendingText="Removing…">Yes, remove</SubmitButton>
            <Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(false)}>Keep it</Button>
        </form>
    );
}

export default DeleteButton;
