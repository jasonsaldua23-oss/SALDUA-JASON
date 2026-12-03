"use client";
import SubmitButton from "@/components/forms/SubmitButton";
import { useSaveForm } from "@/components/forms/useSaveForm";
import type { ButtonProps } from "@/components/ui/button";
import type { FormState } from "@/lib/forms";
import { toast } from "sonner";
import { useEffect } from "react";

// A one-click button for an action that needs no form fields (Accept, Withdraw, Close job, ...).
// Problems are shown as a toast; success messages too, through useSaveForm.
const ActionButton = ({ action, children, pendingText, ...buttonProps }: {
    action: (state: FormState) => Promise<FormState>,
    children: React.ReactNode,
    pendingText?: string,
} & Omit<ButtonProps, "type" | "children">) => {
    const [state, formAction] = useSaveForm(action);
    useEffect(() => {
        if (!state.ok && state.message) toast.error(state.message);
    }, [state]);

    return (
        <form action={formAction} className="contents">
            <SubmitButton pendingText={pendingText} {...buttonProps}>{children}</SubmitButton>
        </form>
    );
}

export default ActionButton;
