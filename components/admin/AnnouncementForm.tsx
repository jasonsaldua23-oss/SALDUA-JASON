"use client";
import { useFormState } from "react-dom";
import FormField, { inputClass } from "@/components/forms/FormField";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { TextAreaField } from "@/components/forms/fields";
import { saveAnnouncementAction } from "@/lib/actions/campus";
import type { FormState } from "@/lib/forms";
import { AUDIENCE_OPTIONS } from "./audiences";

export type AnnouncementFormInitial = { title: string, body: string, audience: string, linkUrl: string, showUntil: string };

const AnnouncementForm = ({ id, initial }: { id: number | null, initial: AnnouncementFormInitial }) => {
    const [state, formAction] = useFormState(saveAnnouncementAction.bind(null, id), {} as FormState);
    const e = state.errors ?? {};
    const v = (key: keyof AnnouncementFormInitial) => state.values?.[key] ?? initial[key];
    return (
        <form action={formAction} className="space-y-4" noValidate>
            <FormMessage message={state.message} />
            <FormField id="title" label="Title" defaultValue={v("title")} errors={e.title} maxLength={120} />
            <TextAreaField id="body" label="Announcement" rows={6} maxLength={2000} defaultValue={v("body")} errors={e.body} />
            <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="audience" label="Who sees it" errors={e.audience}>
                    <select id="audience" name="audience" defaultValue={v("audience")} className={inputClass}>
                        {AUDIENCE_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                </FormField>
                <FormField id="showUntil" label="Show until (optional)" type="date" defaultValue={v("showUntil")} errors={e.showUntil}
                    hint="Hidden after this day. Leave blank to keep it until you remove it." />
            </div>
            <FormField id="linkUrl" label="Link for more details (optional)" type="url" defaultValue={v("linkUrl")} errors={e.linkUrl} placeholder="https://" />
            <SubmitButton pendingText="Saving…">{id ? "Save changes" : "Post announcement"}</SubmitButton>
        </form>
    );
}

export default AnnouncementForm;
