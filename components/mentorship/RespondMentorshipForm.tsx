"use client";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { TextAreaField } from "@/components/forms/fields";
import { useSaveForm } from "@/components/forms/useSaveForm";
import { respondMentorshipAction } from "@/lib/actions/mentorship";

// the mentor accepts or declines, with an optional note either way
const RespondMentorshipForm = ({ mentorshipId, menteeName }: { mentorshipId: number, menteeName: string }) => {
    const [accepted, acceptAction] = useSaveForm(respondMentorshipAction.bind(null, mentorshipId, true));
    const [declined, declineAction] = useSaveForm(respondMentorshipAction.bind(null, mentorshipId, false));
    const problem = [accepted, declined].find((state) => !state.ok && state.message)?.message;
    return (
        <form action={acceptAction} className="space-y-3" noValidate>
            <FormMessage message={problem} />
            <TextAreaField id="message" label={`Note to ${menteeName} (optional)`} rows={3} maxLength={500}
                errors={accepted.errors?.message ?? declined.errors?.message} hint="e.g. when you are free for a first chat, or why you cannot take this on now." />
            <div className="flex flex-wrap gap-2">
                <SubmitButton pendingText="Accepting…">Accept</SubmitButton>
                <SubmitButton formAction={declineAction} variant="outline" pendingText="Sending…">Decline</SubmitButton>
            </div>
        </form>
    );
}

export default RespondMentorshipForm;
