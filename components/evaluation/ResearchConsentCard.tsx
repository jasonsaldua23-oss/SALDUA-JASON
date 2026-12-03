import Link from "next/link";
import { CircleCheck, CircleDashed, FlaskConical } from "lucide-react";
import ActionButton from "@/components/forms/ActionButton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { setResearchConsentAction } from "@/lib/actions/evaluation";
import { getFeedback, hasAnsweredACheck, hasResearchConsent } from "@/models/evaluation.model";

const Step = ({ done, children }: { done: boolean, children: React.ReactNode }) => (
    <li className="flex items-start gap-2">
        {done ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-met" aria-hidden="true" /> : <CircleDashed className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
        <span><span className="sr-only">{done ? "Done: " : "To do: "}</span>{children}</span>
    </li>
);

// Taking part in the Skillbridge evaluation is a separate, optional consent that can be withdrawn at any time.
const ResearchConsentCard = async ({ userId }: { userId: number }) => {
    const [consent, checked, feedbackRow] = await Promise.all([hasResearchConsent(userId), hasAnsweredACheck(userId), getFeedback(userId)]);
    const feedback = !!feedbackRow;

    return (
        <Card id="evaluation" className="scroll-mt-20">
            <CardHeader>
                <CardTitle className="flex items-center gap-2"><FlaskConical className="h-5 w-5 text-primary" aria-hidden="true" />Skillbridge evaluation</CardTitle>
                <CardDescription>
                    Help the research team find out whether Skillbridge suggests the right jobs and explains them clearly. Taking part is optional and does not change your matches.
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
                <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                    <li>Research reviewers see a copy of your profile <strong>without your name, email or ID number</strong> (degree, batch, skills, credentials, experience, interests) and rate how relevant some jobs are for it.</li>
                    <li>You answer a short check on a job&apos;s match explanation and a six-question questionnaire.</li>
                    <li>Results are reported only in totals. You can leave at any time; your case and answers are then no longer used.</li>
                </ul>
                {consent ? (
                    <>
                        <p className="font-medium">You are taking part. Thank you!</p>
                        <ul className="space-y-1.5">
                            <Step done={checked}>Answer the understanding check under &ldquo;Why this match&rdquo; on <Link href="/jobs" className="font-medium text-primary underline-offset-2 hover:underline">any job</Link>.</Step>
                            <Step done={feedback}>Send the <Link href="/career/feedback" className="font-medium text-primary underline-offset-2 hover:underline">questionnaire</Link>.</Step>
                        </ul>
                        <ActionButton action={setResearchConsentAction.bind(null, false)} variant="outline" pendingText="Leaving…">Leave the evaluation</ActionButton>
                    </>
                ) : (
                    <ActionButton action={setResearchConsentAction.bind(null, true)} pendingText="Joining…">I agree to take part</ActionButton>
                )}
            </CardContent>
        </Card>
    );
}

export default ResearchConsentCard;
