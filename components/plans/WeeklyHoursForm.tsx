"use client";
import { inputClass } from "@/components/forms/FormField";
import { cn } from "@/lib/utils";
import SubmitButton from "@/components/forms/SubmitButton";
import { useSaveForm } from "@/components/forms/useSaveForm";
import { setPlanHoursAction } from "@/lib/actions/plans";

const WeeklyHoursForm = ({ planId, weeklyHours }: { planId: number, weeklyHours: number }) => {
    const [state, formAction] = useSaveForm(setPlanHoursAction.bind(null, planId));
    const error = state.errors?.weeklyHours?.[0] ?? (!state.ok ? state.message : undefined);
    return (
        <form action={formAction} className="space-y-1" noValidate>
            <label htmlFor="weeklyHours" className="text-sm font-medium">Study hours a week</label>
            <div className="flex gap-2">
                <input id="weeklyHours" name="weeklyHours" type="number" min={1} max={40} inputMode="numeric" defaultValue={state.values?.weeklyHours ?? weeklyHours}
                    className={cn(inputClass, "w-24")} aria-invalid={error ? true : undefined} aria-describedby={error ? "weeklyHours-error" : undefined} />
                <SubmitButton variant="outline" pendingText="Saving…">Update dates</SubmitButton>
            </div>
            {error && <p id="weeklyHours-error" className="text-xs font-medium text-destructive">{error}</p>}
        </form>
    );
}

export default WeeklyHoursForm;
