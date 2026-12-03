"use client";
import { useEffect } from "react";
import { toast } from "sonner";
import { inputClass } from "@/components/forms/FormField";
import { cn } from "@/lib/utils";
import SubmitButton from "@/components/forms/SubmitButton";
import { useSaveForm } from "@/components/forms/useSaveForm";
import { setRoleAction } from "@/lib/actions/admin";
import { ROLE_LABELS, type Role } from "@/lib/constants";

const RoleForm = ({ userId, name, role, available }: { userId: number, name: string, role: Role, available: Role[] }) => {
    const [state, formAction] = useSaveForm(setRoleAction.bind(null, userId));
    useEffect(() => {
        if (!state.ok && state.message) toast.error(state.message);
    }, [state]);
    return (
        <form action={formAction} className="flex items-center gap-1.5">
            <label htmlFor={`role-${userId}`} className="sr-only">Role for {name}</label>
            <select id={`role-${userId}`} name="role" defaultValue={role} className={cn(inputClass, "h-8 w-auto py-0 text-xs")}>
                {available.map((value) => <option key={value} value={value}>{ROLE_LABELS[value]}</option>)}
            </select>
            <SubmitButton size="sm" variant="outline" className="h-8" pendingText="…" aria-label={`Change role for ${name}`}>Change</SubmitButton>
        </form>
    );
}

export default RoleForm;
