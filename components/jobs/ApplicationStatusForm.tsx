"use client";
import FormMessage from "@/components/forms/FormMessage";
import { inputClass } from "@/components/forms/FormField";
import SubmitButton from "@/components/forms/SubmitButton";
import { useSaveForm } from "@/components/forms/useSaveForm";
import { setApplicationStatusAction } from "@/lib/actions/jobs";
import { APPLICATION_STATUSES } from "@/lib/constants";

// the employer moves an applicant along: received → shortlisted → interview → hired / not selected
const ApplicationStatusForm = ({ applicationId, status, message }: { applicationId: number, status: string, message: string }) => {
    const [state, formAction] = useSaveForm(setApplicationStatusAction.bind(null, applicationId));
    const e = state.errors ?? {};
    const id = (name: string) => `${name}-${applicationId}`;
    return (
        <form action={formAction} className="space-y-3" noValidate>
            {!state.ok && <FormMessage message={state.message} />}
            <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
                <div className="space-y-1">
                    <label htmlFor={id("status")} className="text-sm font-medium">Status</label>
                    <select id={id("status")} name="status" defaultValue={state.values?.status ?? status} className={inputClass}
                        aria-invalid={e.status ? true : undefined}>
                        {Object.entries(APPLICATION_STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                    {e.status && <p className="text-xs font-medium text-destructive">{e.status[0]}</p>}
                </div>
                <div className="space-y-1">
                    <label htmlFor={id("message")} className="text-sm font-medium">Message to the applicant (optional)</label>
                    <input id={id("message")} name="message" maxLength={500} defaultValue={state.values?.message ?? message} className={inputClass}
                        placeholder="e.g. Interview on Monday 9 AM at our Malolos office" aria-invalid={e.message ? true : undefined} />
                    {e.message && <p className="text-xs font-medium text-destructive">{e.message[0]}</p>}
                </div>
            </div>
            <SubmitButton size="sm" pendingText="Saving…">Update and notify</SubmitButton>
        </form>
    );
}

export default ApplicationStatusForm;
