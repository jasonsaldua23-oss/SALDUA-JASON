import type { Metadata } from "next";
import Link from "next/link";
import { CircleCheck } from "lucide-react";
import FeedbackForm from "@/components/evaluation/FeedbackForm";
import NotFoundCard from "@/components/layout/NotFoundCard";
import { Button } from "@/components/ui/button";
import { getViewer } from "@/lib/viewer";
import { dayLabel } from "@/lib/relative-time";
import { getFeedback, hasResearchConsent } from "@/models/evaluation.model";

export const metadata: Metadata = { title: "Evaluation questionnaire" };

// the questionnaire of the Skillbridge evaluation, for graduates who joined it (the /career section is alumni-only)
export default async function FeedbackPage() {
    const viewer = await getViewer();
    if (viewer.role !== "alumni") return <NotFoundCard />;
    const [consent, sent] = await Promise.all([hasResearchConsent(viewer.id), getFeedback(viewer.id)]);

    return (
        <div className="mx-auto max-w-2xl space-y-4">
            <section aria-labelledby="feedback-heading" className="rounded-2xl border bg-card p-5">
                <h1 id="feedback-heading" className="page-title">Evaluation questionnaire</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                    Six statements about your experience with Skillbridge. It takes about two minutes. Answers are used only in totals, with no names.
                </p>
            </section>
            {!consent ? (
                <section className="rounded-2xl border bg-card p-5 text-sm">
                    <p>The questionnaire is for graduates who joined the Skillbridge evaluation.</p>
                    <Button asChild variant="outline" className="mt-3"><Link href="/settings#evaluation">Read about the evaluation</Link></Button>
                </section>
            ) : sent ? (
                <section role="status" className="flex items-start gap-2 rounded-2xl border bg-card p-5 text-sm">
                    <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-met" aria-hidden="true" />
                    <p>You sent your answers on {dayLabel(sent.createdAt)}. Thank you for helping evaluate Skillbridge!</p>
                </section>
            ) : (
                <section aria-label="Questions" className="rounded-2xl border bg-card p-5"><FeedbackForm /></section>
            )}
        </div>
    );
}
