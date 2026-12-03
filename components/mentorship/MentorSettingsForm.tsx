"use client";
import FormField from "@/components/forms/FormField";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { TextAreaField } from "@/components/forms/fields";
import { useSaveForm } from "@/components/forms/useSaveForm";
import { saveMentorSettingsAction } from "@/lib/actions/mentorship";
import { MENTOR_TOPICS } from "@/lib/constants";
import type { IMentorSettings } from "@/models/mentorship.model";

const MentorSettingsForm = ({ settings }: { settings: IMentorSettings }) => {
    const [state, formAction] = useSaveForm(saveMentorSettingsAction);
    const e = state.errors ?? {};
    return (
        <form action={formAction} className="space-y-5" noValidate>
            {!state.ok && <FormMessage message={state.message} />}
            <label className="flex items-start gap-3 rounded-md border p-3">
                <input type="checkbox" name="accepting" defaultChecked={settings.accepting} className="mt-1 h-4 w-4 accent-[hsl(var(--primary))]" />
                <span>
                    <span className="block text-sm font-medium">I am open to mentoring</span>
                    <span className="block text-xs text-muted-foreground">Graduates of your batch or later can find you and send you requests. You choose whom to accept.</span>
                </span>
            </label>
            <fieldset className="space-y-2" aria-describedby={e.topics ? "topics-error" : undefined}>
                <legend className="text-sm font-medium">Topics I can help with</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                    {MENTOR_TOPICS.map((topic) => (
                        <label key={topic} className="flex items-center gap-2 text-sm">
                            <input type="checkbox" name="topics" value={topic} defaultChecked={settings.topics.includes(topic)} className="h-4 w-4 accent-[hsl(var(--primary))]" />
                            {topic}
                        </label>
                    ))}
                </div>
                {e.topics && <p id="topics-error" className="text-xs font-medium text-destructive">{e.topics[0]}</p>}
            </fieldset>
            <FormField id="availability" label="When you are usually free" defaultValue={state.values?.availability ?? settings.availability} errors={e.availability}
                placeholder="e.g. Saturday mornings, online or in Malolos" maxLength={200} />
            <FormField id="maxMentees" label="Most mentees at a time" type="number" min={1} max={10} inputMode="numeric"
                defaultValue={state.values?.maxMentees ?? String(settings.maxMentees)} errors={e.maxMentees} className="max-w-xs" />
            <TextAreaField id="about" label="How you can help (optional)" rows={4} maxLength={1000} defaultValue={state.values?.about ?? settings.about} errors={e.about}
                placeholder="Your path since graduating, and what you enjoy helping with." />
            <SubmitButton pendingText="Saving…">Save mentor settings</SubmitButton>
        </form>
    );
}

export default MentorSettingsForm;
