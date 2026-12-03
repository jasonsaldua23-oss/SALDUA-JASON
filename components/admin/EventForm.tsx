"use client";
import { useFormState } from "react-dom";
import FormField, { inputClass } from "@/components/forms/FormField";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { TextAreaField } from "@/components/forms/fields";
import { saveEventAction } from "@/lib/actions/campus";
import type { FormState } from "@/lib/forms";
import { AUDIENCE_OPTIONS } from "./audiences";

export type EventFormInitial = {
    title: string, description: string, startsAt: string, endsAt: string, location: string, linkUrl: string, audience: string, capacity: string,
};

const EventForm = ({ id, initial }: { id: number | null, initial: EventFormInitial }) => {
    const [state, formAction] = useFormState(saveEventAction.bind(null, id), {} as FormState);
    const e = state.errors ?? {};
    const v = (key: keyof EventFormInitial) => state.values?.[key] ?? initial[key];
    return (
        <form action={formAction} className="space-y-4" noValidate>
            <FormMessage message={state.message} />
            <FormField id="title" label="Event name" defaultValue={v("title")} errors={e.title} maxLength={120} placeholder="e.g. Graduate Job Fair 2026" />
            <TextAreaField id="description" label="Description" rows={6} maxLength={3000} defaultValue={v("description")} errors={e.description}
                hint="What happens, who should come, what to bring." />
            <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="startsAt" label="Starts (Philippine time)" type="datetime-local" defaultValue={v("startsAt")} errors={e.startsAt} />
                <FormField id="endsAt" label="Ends (optional)" type="datetime-local" defaultValue={v("endsAt")} errors={e.endsAt} />
                <FormField id="location" label="Where" defaultValue={v("location")} errors={e.location} maxLength={200} placeholder="e.g. the school gym, or Online" />
                <FormField id="audience" label="Who it is for" errors={e.audience}>
                    <select id="audience" name="audience" defaultValue={v("audience")} className={inputClass}>
                        {AUDIENCE_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                </FormField>
            </div>
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
                <FormField id="linkUrl" label="Registration or meeting link (optional)" type="url" defaultValue={v("linkUrl")} errors={e.linkUrl} placeholder="https://" />
                <FormField id="capacity" label="Places (optional)" type="number" inputMode="numeric" min={1} defaultValue={v("capacity")} errors={e.capacity}
                    hint="Blank for no limit." />
            </div>
            <SubmitButton pendingText="Saving…">{id ? "Save changes" : "Add event"}</SubmitButton>
        </form>
    );
}

export default EventForm;
