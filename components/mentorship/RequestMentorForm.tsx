"use client";
import { useFormState } from "react-dom";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { TextAreaField } from "@/components/forms/fields";
import FormField, { inputClass } from "@/components/forms/FormField";
import { requestMentorAction } from "@/lib/actions/mentorship";
import type { FormState } from "@/lib/forms";

const RequestMentorForm = ({ mentorId, mentorName, topics, defaultTopic }: { mentorId: number, mentorName: string, topics: string[], defaultTopic?: string }) => {
    const [state, formAction] = useFormState(requestMentorAction.bind(null, mentorId), {} as FormState);
    const e = state.errors ?? {};
    return (
        <form action={formAction} className="space-y-4" noValidate>
            <FormMessage message={state.message} />
            <FormField id="topic" label="What would you like help with?" errors={e.topic}>
                <select id="topic" name="topic" defaultValue={state.values?.topic ?? defaultTopic ?? ""} className={inputClass} aria-invalid={e.topic ? true : undefined}>
                    <option value="" disabled>Choose…</option>
                    {topics.map((topic) => <option key={topic}>{topic}</option>)}
                </select>
            </FormField>
            <TextAreaField id="message" label={`Message to ${mentorName}`} rows={5} maxLength={1000} defaultValue={state.values?.message} errors={e.message}
                hint="Introduce yourself, where you are now, and what you hope to learn." />
            <SubmitButton pendingText="Sending…">Send request</SubmitButton>
        </form>
    );
}

export default RequestMentorForm;
