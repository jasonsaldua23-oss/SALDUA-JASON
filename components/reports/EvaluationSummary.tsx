import { FEEDBACK_QUESTIONS, TARGETS, understandingRate } from "@/lib/evaluation";
import { MIN_GROUP } from "@/lib/outcomes";
import { countCompletedEvaluations, countRecruited, feedbackSummary, listConsentedCheckAnswers } from "@/models/evaluation.model";

const pct = (value: number | null) => (value === null ? "–" : `${Math.round(value * 100)}%`);
const maskedCount = (n: number) => (n > 0 && n < MIN_GROUP ? `< ${MIN_GROUP}` : String(n));

// What graduates taking part in the evaluation said (objective 7), for the outcome reports. Consenting graduates only;
// nothing is shown until at least MIN_GROUP of them have answered.
const EvaluationSummary = async () => {
    const [answers, feedback, completed, recruited] = await Promise.all([
        listConsentedCheckAnswers(), feedbackSummary(), countCompletedEvaluations(), countRecruited(),
    ]);
    const understanding = understandingRate(answers);

    return (
        <section aria-labelledby="evaluation-summary-heading" className="rounded-2xl border bg-card p-5">
            <h2 id="evaluation-summary-heading" className="font-semibold">Skillbridge evaluation</h2>
            <p className="mt-0.5 max-w-3xl text-sm text-muted-foreground">
                Graduates who agreed to take part answer a check on a match explanation and a short questionnaire. Only their answers count, and only in totals.
            </p>
            <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-md bg-muted p-3">
                    <dt className="text-xs text-muted-foreground">Graduates taking part (target {TARGETS.recruitment})</dt>
                    <dd className="tabular text-2xl font-bold">{maskedCount(recruited)}</dd>
                </div>
                <div className="rounded-md bg-muted p-3">
                    <dt className="text-xs text-muted-foreground">Evaluations completed (target {TARGETS.evaluations})</dt>
                    <dd className="tabular text-2xl font-bold">{maskedCount(completed)}</dd>
                </div>
                <div className="rounded-md bg-muted p-3">
                    <dt className="text-xs text-muted-foreground">Read their first explanation correctly (target {pct(TARGETS.understanding)})</dt>
                    <dd className="tabular text-2xl font-bold">{understanding.people >= MIN_GROUP ? pct(understanding.rate) : "–"}</dd>
                    <dd className="text-xs text-muted-foreground">
                        {understanding.people >= MIN_GROUP ? `${understanding.right} of ${understanding.people} graduates` : `Shown once at least ${MIN_GROUP} graduates answer`}
                    </dd>
                </div>
            </dl>
            <h3 className="mt-5 text-sm font-semibold">
                Questionnaire {feedback.n >= MIN_GROUP ? `(${feedback.n} answers)` : ""}
            </h3>
            {feedback.n < MIN_GROUP ? (
                <p className="mt-1 text-sm text-muted-foreground">Averages appear once at least {MIN_GROUP} graduates have answered.</p>
            ) : (
                <ul className="mt-2 space-y-3">
                    {FEEDBACK_QUESTIONS.map((question, i) => {
                        const value = feedback.means[i] ?? 0;
                        const pctWidth = Math.max(0, Math.min(100, ((value - 1) / 3) * 100));
                        return (
                            <li key={question} className="space-y-1 text-sm">
                                <div className="flex items-baseline justify-between gap-3">
                                    <span>{question}</span>
                                    <span className="tabular shrink-0 text-right text-xs text-muted-foreground">{value.toFixed(2)} / 4</span>
                                </div>
                                <span className="block h-2.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
                                    <span className="block h-full rounded-full bg-primary" style={{ width: `${pctWidth}%` }} />
                                </span>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}

export default EvaluationSummary;
