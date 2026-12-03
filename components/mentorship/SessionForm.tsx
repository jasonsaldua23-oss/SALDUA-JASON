"use client";
import { useRef } from "react";
import FormField, { inputClass } from "@/components/forms/FormField";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { TextAreaField } from "@/components/forms/fields";
import { useSaveForm } from "@/components/forms/useSaveForm";
import { proposeSessionAction } from "@/lib/actions/mentorship";
import { SESSION_MODES } from "@/lib/constants";

const DURATIONS = [30, 45, 60, 90, 120];

// propose a session: when (Philippine time), how long, online or in person, and what to talk about
const SessionForm = ({ mentorshipId, minValue }: { mentorshipId: number, minValue: string }) => {
    const form = useRef<HTMLFormElement>(null);
    const [state, formAction] = useSaveForm(proposeSessionAction.bind(null, mentorshipId), () => form.current?.reset());
    const e = state.errors ?? {};
    return (
        <form ref={form} action={formAction} className="space-y-4" noValidate>
            {!state.ok && <FormMessage message={state.message} />}
            <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="scheduledAt" label="Date and time (Philippine time)" type="datetime-local" min={minValue}
                    defaultValue={state.values?.scheduledAt} errors={e.scheduledAt} />
                <FormField id="durationMinutes" label="Length" errors={e.durationMinutes}>
                    <select id="durationMinutes" name="durationMinutes" defaultValue={state.values?.durationMinutes ?? "60"} className={inputClass}>
                        {DURATIONS.map((minutes) => <option key={minutes} value={minutes}>{minutes < 60 ? `${minutes} minutes` : `${minutes / 60} hour${minutes === 60 ? "" : "s"}`}</option>)}
                    </select>
                </FormField>
                <FormField id="mode" label="Where" errors={e.mode}>
                    <select id="mode" name="mode" defaultValue={state.values?.mode ?? "online"} className={inputClass}>
                        {Object.entries(SESSION_MODES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                </FormField>
                <FormField id="location" label="Meeting link or place" defaultValue={state.values?.location} errors={e.location} maxLength={300}
                    placeholder="https://meet… or e.g. the school library" />
            </div>
            <TextAreaField id="agenda" label="What to talk about (optional)" rows={3} maxLength={1000} defaultValue={state.values?.agenda} errors={e.agenda} />
            <SubmitButton pendingText="Sending…">Propose session</SubmitButton>
        </form>
    );
}

export default SessionForm;
