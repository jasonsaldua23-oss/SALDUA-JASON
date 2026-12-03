"use client";
import { useFormState } from "react-dom";
import FormField from "@/components/forms/FormField";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { createPlanAction } from "@/lib/actions/plans";
import type { FormState } from "@/lib/forms";

const CreatePlanForm = ({ jobId, defaultHours }: { jobId: number, defaultHours: number }) => {
    const [state, formAction] = useFormState(createPlanAction.bind(null, jobId), {} as FormState);
    return (
        <form action={formAction} className="space-y-3" noValidate>
            <FormMessage message={state.message} />
            <FormField id="weeklyHours" label="Hours you can study each week" type="number" min={1} max={40} inputMode="numeric"
                defaultValue={state.values?.weeklyHours ?? String(defaultHours)} errors={state.errors?.weeklyHours}
                hint="Target dates are worked out from this. You can change it later." className="max-w-xs" />
            <SubmitButton pendingText="Making your plan…">Make a development plan</SubmitButton>
        </form>
    );
}

export default CreatePlanForm;
