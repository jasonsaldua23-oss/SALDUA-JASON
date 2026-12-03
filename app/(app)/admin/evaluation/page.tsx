import type { Metadata } from "next";
import Link from "next/link";
import { CircleCheck, CircleDashed, Download } from "lucide-react";
import ActionButton from "@/components/forms/ActionButton";
import { Button } from "@/components/ui/button";
import { createCasesAction, setWeightsFrozenAction } from "@/lib/actions/evaluation";
import { requireAdmin } from "@/lib/auth/guards";
import { BASELINE_DESCRIPTION, LIST_SIZE, MIN_JOBS, MIN_PROFILE, MIN_SKILLS, TARGETS, evaluationResults, understandingRate } from "@/lib/evaluation";
import { dayLabel } from "@/lib/relative-time";
import {
    catalogueFigures, countCases, countCompletedEvaluations, countRecruited, listConsentedCheckAnswers, listEligibleGraduates, loadResultsData, reviewerProgress,
    weightsFrozenAt,
} from "@/models/evaluation.model";

export const metadata: Metadata = { title: "Evaluation" };

const two = (value: number | null) => (value === null ? "–" : value.toFixed(2));
const signed = (value: number | null) => (value === null ? "–" : `${value >= 0 ? "+" : ""}${value.toFixed(2)}`);
const pValue = (p: number | null) => (p === null ? "–" : p < 0.001 ? "< 0.001" : p.toFixed(3));
const pct = (value: number | null) => (value === null ? "–" : `${Math.round(value * 100)}%`);

const Check = ({ done, children }: { done: boolean, children: React.ReactNode }) => (
    <li className="flex items-start gap-2">
        {done ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-met" aria-hidden="true" /> : <CircleDashed className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
        <span><span className="sr-only">{done ? "Done: " : "Not yet: "}</span>{children}</span>
    </li>
);

const Kpi = ({ label, value, hint }: { label: string, value: string, hint?: string }) => (
    <div className="rounded-md bg-muted p-3">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="tabular text-2xl font-bold">{value}</dd>
        {hint && <dd className="text-xs text-muted-foreground">{hint}</dd>}
    </div>
);

type Summary = ReturnType<typeof evaluationResults>;

const CaseTable = ({ rows, caption }: { rows: Summary["rows"], caption: string }) => (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={caption}>
        <table className="w-full min-w-[30rem] text-sm">
            <caption className="sr-only">{caption}</caption>
            <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                    <th scope="col" className="py-2 pr-3 font-medium">Case</th>
                    <th scope="col" className="py-2 pr-3 font-medium">Graduate</th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">Skillbridge</th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">Baseline</th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">Reviewers</th>
                    <th scope="col" className="py-2 text-right font-medium">Accessible jobs</th>
                </tr>
            </thead>
            <tbody className="divide-y">
                {rows.map((row) => (
                    <tr key={row.caseId}>
                        <th scope="row" className="py-2 pr-3 text-left font-normal">{row.caseId}</th>
                        <td className="py-2 pr-3 font-mono text-xs">{row.code}</td>
                        <td className="tabular py-2 pr-3 text-right">{two(row.skillbridge)}</td>
                        <td className="tabular py-2 pr-3 text-right">{two(row.baseline)}</td>
                        <td className="tabular py-2 pr-3 text-right">{row.reviewers}</td>
                        <td className="tabular py-2 text-right">{row.accessible}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    </div>
);

// Objective 6 (recommendation relevance) and objective 7 (alumni evaluations), set up and read here.
export default async function EvaluationPage() {
    await requireAdmin();
    const [frozen, figures, eligibleList, cases, data, reviewers, checkAnswers, recruited, completed] = await Promise.all([
        weightsFrozenAt(),
        catalogueFigures(),
        listEligibleGraduates(),
        countCases(),
        loadResultsData(),
        reviewerProgress(),
        listConsentedCheckAnswers(),
        countRecruited(),
        countCompletedEvaluations(),
    ]);
    const eligible = eligibleList.length;
    const results = evaluationResults(data.cases, data.ratings, data.withdrawn);
    const liveCases = cases - data.withdrawn.size;
    const understanding = understandingRate(checkAnswers);
    const p = results.paired;

    const targets: { label: string, now: string, target: string, met: boolean }[] = [
        { label: "Skills in the catalogue (objective 3)", now: String(figures.skills), target: String(TARGETS.skills), met: figures.skills >= TARGETS.skills },
        { label: "Job profiles from verified employers (objective 3)", now: String(figures.jobProfiles), target: String(TARGETS.jobProfiles), met: figures.jobProfiles >= TARGETS.jobProfiles },
        { label: "Verified employer organizations (objective 2)", now: String(figures.employers), target: String(TARGETS.employers), met: figures.employers >= TARGETS.employers },
        { label: "Complete paired cases (objective 6)", now: String(results.n), target: String(TARGETS.cases), met: results.n >= TARGETS.cases },
        { label: "Skillbridge precision@5 (objective 6)", now: results.n >= 2 ? two(results.skillbridge) : "–", target: two(TARGETS.precision), met: results.n >= 2 && (results.skillbridge ?? 0) >= TARGETS.precision },
        { label: "Improvement over the baseline (objective 6)", now: results.n >= 2 ? signed(p.mean) : "–", target: signed(TARGETS.gain), met: results.n >= 2 && (p.mean ?? -1) >= TARGETS.gain },
        { label: "Graduates recruited (objective 7)", now: String(recruited), target: String(TARGETS.recruitment), met: recruited >= TARGETS.recruitment },
        { label: "Alumni evaluations completed (objective 7)", now: String(completed), target: String(TARGETS.evaluations), met: completed >= TARGETS.evaluations },
        { label: "Read their first explanation correctly (objective 7)", now: pct(understanding.rate), target: pct(TARGETS.understanding), met: (understanding.rate ?? 0) >= TARGETS.understanding },
    ];

    return (
        <div className="space-y-4">
            <section aria-labelledby="evaluation-heading" className="rounded-2xl border bg-card p-5">
                <h1 id="evaluation-heading" className="page-title">Evaluation</h1>
                <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
                    Do Skillbridge&apos;s suggestions beat a simple baseline? Reviewers rate a pooled, shuffled list of jobs for an anonymous graduate profile without knowing
                    which method suggested each one. Precision@{LIST_SIZE} is the share of a method&apos;s {LIST_SIZE} jobs they rate relevant.
                </p>
            </section>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <section aria-labelledby="setup-heading" className="rounded-2xl border bg-card p-5">
                    <h2 id="setup-heading" className="font-semibold">Set up cases</h2>
                    <ul className="mt-3 space-y-2 text-sm">
                        <Check done={!!frozen}>
                            Match weights frozen{frozen ? ` on ${dayLabel(frozen)}` : ""}.{" "}
                            <Link href="/admin/settings" className="font-medium text-primary underline-offset-2 hover:underline">Match weights</Link>
                        </Check>
                        <Check done={figures.openJobs >= MIN_JOBS}>Open jobs: <strong className="tabular">{figures.openJobs}</strong> (at least {MIN_JOBS})</Check>
                        <Check done={eligible > 0}>
                            Graduates eligible: <strong className="tabular">{eligible}</strong> (taking part, {MIN_SKILLS}+ skills, profile checklist {MIN_PROFILE}%+)
                        </Check>
                        <Check done={cases > 0}>
                            Cases: <strong className="tabular">{liveCases}</strong>{data.withdrawn.size > 0 && ` (${data.withdrawn.size} left out: the graduate withdrew)`}
                        </Check>
                    </ul>
                    <div className="mt-4 flex flex-wrap gap-2">
                        {!frozen && <ActionButton action={setWeightsFrozenAction.bind(null, true)} variant="outline" pendingText="Freezing…">Freeze the weights</ActionButton>}
                        <ActionButton action={createCasesAction} pendingText="Creating…" disabled={!frozen}>Create cases for eligible graduates</ActionButton>
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">Each case is a snapshot, so later profile or job changes do not alter what reviewers rate.</p>
                </section>

                <section aria-labelledby="reviewers-heading" className="rounded-2xl border bg-card p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                        <h2 id="reviewers-heading" className="font-semibold">Reviewers</h2>
                        <Button asChild variant="outline" size="sm">
                            <a href="/api/admin/evaluation-ratings.csv" download><Download className="mr-1.5 h-4 w-4" aria-hidden="true" />Ratings CSV</a>
                        </Button>
                    </div>
                    {reviewers.length === 0 ? (
                        <p className="mt-2 text-sm text-muted-foreground">
                            No reviewers yet. Add research reviewer accounts under <Link href="/admin/users" className="font-medium text-primary underline-offset-2 hover:underline">Users</Link>.
                        </p>
                    ) : (
                        <ul className="mt-3 divide-y text-sm">
                            {reviewers.map((r) => (
                                <li key={r.id} className="flex justify-between gap-3 py-2">
                                    <span>{r.firstName} {r.lastName}</span>
                                    <span className="tabular text-muted-foreground">{r.complete} of {liveCases} cases rated</span>
                                </li>
                            ))}
                        </ul>
                    )}
                    <p className="mt-2 text-xs text-muted-foreground">Two reviewers per case let Skillbridge measure their agreement.</p>
                </section>
            </div>

            <section aria-labelledby="baseline-heading" className="rounded-2xl border bg-card p-5">
                <h2 id="baseline-heading" className="font-semibold">Baseline</h2>
                <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
                    Project-defined, because the published BIT Connect study does not document its matching method. {BASELINE_DESCRIPTION} Both methods rank the same open jobs
                    for the same profile snapshot.
                </p>
            </section>

            <section aria-labelledby="results-heading" className="rounded-2xl border bg-card p-5">
                <h2 id="results-heading" className="font-semibold">Results</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                    Complete paired cases: <strong className="tabular">{results.n}</strong> of the {TARGETS.cases} targeted ({results.twoReviewers} rated by two reviewers).
                    Cases with fewer than {LIST_SIZE} accessible jobs are reported separately below.
                </p>
                {results.n < 2 ? (
                    <p role="status" className="mt-3 text-sm text-muted-foreground">Results appear once at least two cases are fully rated.</p>
                ) : (
                    <>
                        <dl className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-5">
                            <Kpi label={`Skillbridge precision@${LIST_SIZE} (target ${two(TARGETS.precision)})`} value={two(results.skillbridge)} />
                            <Kpi label={`Baseline precision@${LIST_SIZE}`} value={two(results.baseline)} />
                            <Kpi label={`Mean paired difference (target ${signed(TARGETS.gain)})`} value={signed(p.mean)}
                                hint={p.ci ? `95% CI ${two(p.ci[0])} to ${two(p.ci[1])}` : undefined} />
                            <Kpi label={`Paired t-test p-value (${p.n} cases)`} value={pValue(p.p)} />
                            <Kpi label="Reviewer agreement (Cohen's kappa)" value={two(results.kappa)} />
                        </dl>
                        <div className="mt-4"><CaseTable rows={results.rows} caption="Precision for each case" /></div>
                    </>
                )}
            </section>

            <section aria-labelledby="few-heading" className="rounded-2xl border bg-card p-5">
                <h2 id="few-heading" className="font-semibold">Cases with fewer than {LIST_SIZE} accessible jobs ({results.few.n})</h2>
                <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
                    A job is accessible unless the graduate is known to lack one of its required credentials. With fewer than {LIST_SIZE}, Skillbridge&apos;s list must include jobs
                    they cannot apply for yet, so these cases are kept out of the main result.
                </p>
                {results.few.n > 0 && (
                    <>
                        <dl className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
                            <Kpi label="Skillbridge precision@5" value={two(results.few.skillbridge)} />
                            <Kpi label="Baseline precision@5" value={two(results.few.baseline)} />
                            <Kpi label="Mean paired difference" value={signed(results.few.paired.mean)}
                                hint={results.few.paired.ci ? `95% CI ${two(results.few.paired.ci[0])} to ${two(results.few.paired.ci[1])}` : undefined} />
                            <Kpi label="p-value" value={pValue(results.few.paired.p)} />
                        </dl>
                        <div className="mt-4"><CaseTable rows={results.few.rows} caption="Cases with few accessible jobs" /></div>
                    </>
                )}
            </section>

            <section aria-labelledby="targets-heading" className="rounded-2xl border bg-card p-5">
                <h2 id="targets-heading" className="font-semibold">Proposal targets</h2>
                <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Progress toward the proposal's targets">
                    <table className="w-full min-w-[28rem] text-sm">
                        <caption className="sr-only">Progress toward the proposal&apos;s targets</caption>
                        <thead>
                            <tr className="border-b text-left text-xs text-muted-foreground">
                                <th scope="col" className="py-2 pr-3 font-medium">Measure</th>
                                <th scope="col" className="py-2 pr-3 text-right font-medium">Now</th>
                                <th scope="col" className="py-2 pr-3 text-right font-medium">Target</th>
                                <th scope="col" className="py-2 text-right font-medium">Status</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {targets.map((t) => (
                                <tr key={t.label}>
                                    <th scope="row" className="py-2 pr-3 text-left font-normal">{t.label}</th>
                                    <td className="tabular py-2 pr-3 text-right">{t.now}</td>
                                    <td className="tabular py-2 pr-3 text-right">{t.target}</td>
                                    <td className={t.met ? "py-2 text-right font-medium text-met" : "py-2 text-right text-muted-foreground"}>{t.met ? "Met" : "Not yet"}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    );
}
