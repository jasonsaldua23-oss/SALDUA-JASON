import { Download, ShieldCheck } from "lucide-react";
import { inputClass } from "@/components/forms/FormField";
import Bars from "@/components/reports/Bars";
import { Button } from "@/components/ui/button";
import { EMPLOYMENT_STATUSES } from "@/lib/constants";
import { parsePositiveInt } from "@/lib/forms";
import { masked, suppressDistribution } from "@/lib/outcomes";
import { MIN_GROUP, employmentStatusOf, summarize } from "@/lib/tracer";
import { listTracerResponses, tracerCoverage } from "@/models/campus.model";
import { directoryBatches, directoryPrograms } from "@/models/directory.model";

const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

// Tracer survey results, for career services (Admin → Tracer results) and faculty (Outcomes → Tracer results).
// Aggregates only: a group with fewer than MIN_GROUP responses shows nothing.
const TracerResults = async ({ searchParams }: { searchParams: { batch?: string, spec?: string } }) => {
    const gradYear = parsePositiveInt(searchParams.batch) ?? undefined;
    const [programs, batches] = await Promise.all([directoryPrograms(), directoryBatches()]);
    const program = programs.find((p) => p === searchParams.spec);
    const filters = { gradYear, program };
    const [rows, coverage] = await Promise.all([listTracerResponses(filters), tracerCoverage(filters)]);
    const summary = summarize(rows.map((row) => row.answers));
    const shown = rows.length >= MIN_GROUP;
    const statuses = EMPLOYMENT_STATUSES.map((status) => ({ status, count: rows.filter((row) => employmentStatusOf(row.answers) === status).length }));

    return (
        <div className="space-y-4">
            <section aria-labelledby="tracer-heading" className="space-y-4 rounded-2xl border bg-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h1 id="tracer-heading" className="page-title">Graduate tracer results</h1>
                        <p className="text-sm text-muted-foreground">Verified alumni only. Groups with fewer than {MIN_GROUP} responses are hidden so nobody can be identified.</p>
                    </div>
                    <Button asChild variant="outline">
                        <a href="/api/admin/tracer.csv" download><Download className="mr-1.5 h-4 w-4" aria-hidden="true" />Download CSV (by batch and program)</a>
                    </Button>
                </div>
                <form method="get" className="flex flex-wrap items-end gap-2">
                    <div className="space-y-1">
                        <label htmlFor="batch" className="text-sm font-medium">Batch</label>
                        <select id="batch" name="batch" defaultValue={gradYear ?? ""} className={inputClass}>
                            <option value="">All batches</option>
                            {batches.map((year) => <option key={year} value={year}>{year}</option>)}
                        </select>
                    </div>
                    <div className="space-y-1">
                        <label htmlFor="spec" className="text-sm font-medium">Degree program</label>
                        <select id="spec" name="spec" defaultValue={program ?? ""} className={inputClass}>
                            <option value="">All programs</option>
                            {programs.map((p) => <option key={p}>{p}</option>)}
                        </select>
                    </div>
                    <Button type="submit" variant="outline">Show</Button>
                </form>
                <dl className="grid grid-cols-3 gap-3">
                    <div className="rounded-md bg-muted p-3">
                        <dt className="text-xs text-muted-foreground">Verified alumni</dt>
                        <dd className="tabular text-2xl font-bold">{coverage.alumni > 0 && coverage.alumni < MIN_GROUP ? `< ${MIN_GROUP}` : coverage.alumni}</dd>
                    </div>
                    <div className="rounded-md bg-muted p-3">
                        <dt className="text-xs text-muted-foreground">Responses</dt>
                        <dd className="tabular text-2xl font-bold">{coverage.responded > 0 && coverage.responded < MIN_GROUP ? `< ${MIN_GROUP}` : coverage.responded}</dd>
                    </div>
                    <div className="rounded-md bg-muted p-3">
                        <dt className="text-xs text-muted-foreground">Response rate</dt>
                        <dd className="tabular text-2xl font-bold">{coverage.responded > 0 && coverage.responded < MIN_GROUP ? "–" : `${percent(coverage.responded, coverage.alumni)}%`}</dd>
                    </div>
                </dl>
            </section>

            {!shown ? (
                <p role="status" className="flex items-start gap-2 rounded-2xl border bg-card p-5 text-sm">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    This group has {rows.length === 0 ? "no responses" : `fewer than ${MIN_GROUP} responses`}, so its answers are hidden. Choose a wider group.
                </p>
            ) : (
                <>
                    <section aria-labelledby="status-heading" className="rounded-2xl border bg-card p-5">
                        <h2 id="status-heading" className="mb-3 font-semibold">Employment status</h2>
                        <Bars rows={suppressDistribution(statuses.map(({ status, count }) => ({ label: status, count: masked(count) })))} total={rows.length} minGroup={MIN_GROUP} />
                    </section>
                    {summary.questions.filter((q) => q.asked > 0).map((question) => (
                        <section key={question.key} aria-label={question.label} className="rounded-2xl border bg-card p-5">
                            <h2 className="font-semibold">{question.label}</h2>
                            {question.asked < MIN_GROUP ? (
                                <p className="mt-1 text-sm text-muted-foreground">Fewer than {MIN_GROUP} answers: hidden.</p>
                            ) : (
                                <>
                                    <p className="mb-3 text-xs text-muted-foreground">{question.asked} answered{question.asked < rows.length && " (asked only when it applied)"}</p>
                                    <Bars rows={suppressDistribution(question.counts.map(({ option, count }) => ({ label: option, count: masked(count) })))} total={question.asked} minGroup={MIN_GROUP} />
                                </>
                            )}
                        </section>
                    ))}
                    {summary.suggestions.length >= MIN_GROUP && (
                        <section aria-labelledby="suggestions-heading" className="rounded-2xl border bg-card p-5">
                            <h2 id="suggestions-heading" className="mb-2 font-semibold">Curriculum suggestions ({summary.suggestions.length})</h2>
                            <ul className="space-y-2 text-sm">{summary.suggestions.map((text, i) => <li key={i} className="whitespace-pre-line rounded-md bg-muted/50 p-3">{text}</li>)}</ul>
                        </section>
                    )}
                </>
            )}
        </div>
    );
}

export default TracerResults;
