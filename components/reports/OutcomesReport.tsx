import Link from "next/link";
import { ClipboardList, Download, ShieldCheck } from "lucide-react";
import { inputClass } from "@/components/forms/FormField";
import Bars from "@/components/reports/Bars";
import { Button } from "@/components/ui/button";
import {
    MIN_GROUP, employmentReport, masked, percentOf, priorityGaps, secondarySuppressedIndexes, statusDistribution,
    suppressDistribution, distribution, type EmploymentGroup,
} from "@/lib/outcomes";
import { tracerCoverage } from "@/models/campus.model";
import { applicationActivity, listVerifiedGraduates, outcomePrograms, planActivity } from "@/models/outcomes.model";

const shown = (n: number) => masked(n) ?? `fewer than ${MIN_GROUP}`;

const Tile = ({ label, value, hint }: { label: string, value: string | number, hint?: string }) => (
    <li className="rounded-2xl border bg-card p-4">
        <p className="tabular text-3xl font-extrabold">{value}</p>
        <p className="mt-1 text-sm text-muted-foreground">{label}</p>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </li>
);

const Section = ({ id, title, description, children, actions }: {
    id: string, title: string, description?: React.ReactNode, children: React.ReactNode, actions?: React.ReactNode,
}) => (
    <section aria-labelledby={id} className="rounded-2xl border bg-card p-5">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
                <h2 id={id} className="font-semibold">{title}</h2>
                {description && <p className="mt-0.5 max-w-3xl text-sm text-muted-foreground">{description}</p>}
            </div>
            {actions}
        </div>
        {children}
    </section>
);

// employment rates per group; a group with fewer than MIN_GROUP answers shows no rates, and secondary suppression protects a single small group
const EmploymentTable = ({ caption, groupLabel, groups }: { caption: string, groupLabel: string, groups: EmploymentGroup[] }) => {
    const secondaryGrad = secondarySuppressedIndexes(groups, (group) => group.graduates > 0 && group.graduates < MIN_GROUP, (group) => group.graduates);
    const secondaryRates = secondarySuppressedIndexes(groups, (group) => group.answered > 0 && group.answered < MIN_GROUP, (group) => group.answered);
    return (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={caption}>
            <table className="w-full min-w-[28rem] text-sm">
                <caption className="sr-only">{caption}</caption>
                <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                        <th scope="col" className="py-2 pr-3 font-medium">{groupLabel}</th>
                        <th scope="col" className="py-2 pr-3 text-right font-medium">Graduates</th>
                        <th scope="col" className="py-2 pr-3 text-right font-medium">Employed</th>
                        <th scope="col" className="py-2 text-right font-medium">In a related field</th>
                    </tr>
                </thead>
                <tbody className="divide-y">
                    {groups.map((group, index) => (
                        <tr key={group.label}>
                            <th scope="row" className="py-2 pr-3 text-left font-normal">{group.label}</th>
                            <td className="tabular py-2 pr-3 text-right">
                                {secondaryGrad.has(index) ? "hidden for privacy" : shown(group.graduates)}
                            </td>
                            {group.hidden ? (
                                <td colSpan={2} className="py-2 text-right text-xs text-muted-foreground">Hidden: fewer than {MIN_GROUP} answered</td>
                            ) : secondaryRates.has(index) ? (
                                <td colSpan={2} className="py-2 text-right text-xs text-muted-foreground">Hidden to protect a small group</td>
                            ) : (
                                <>
                                    <td className="tabular py-2 pr-3 text-right">{percentOf(group.employed, group.answered)}%</td>
                                    <td className="tabular py-2 text-right">{percentOf(group.related, group.answered)}%</td>
                                </>
                            )}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
};

// Graduate outcomes: employment by batch and program, distributions, the most common priority gaps, and activity.
// Shown to career services (/admin/outcomes) and faculty (/outcomes); totals only, small groups hidden.
const OutcomesReport = async ({ program: requested, tracerHref, extra }: { program?: string, tracerHref: string, extra?: React.ReactNode }) => {
    const programs = await outcomePrograms();
    const program = programs.find((p) => p === requested);
    const [graduates, coverage, plans, applications, gaps] = await Promise.all([
        listVerifiedGraduates(), tracerCoverage(), planActivity(), applicationActivity(), priorityGaps(program),
    ]);
    const employment = employmentReport(graduates);
    const top = gaps.rows[0]?.graduates ?? 1;
    const overall = employment.overall;
    const tracerHidden = (coverage.responded > 0 && coverage.responded < MIN_GROUP) || (coverage.alumni > 0 && coverage.alumni < MIN_GROUP);
    const secondaryAppStatus = secondarySuppressedIndexes(applications.byStatus, (row) => row.n > 0 && row.n < MIN_GROUP, (row) => row.n);

    return (
        <div className="space-y-4">
            <section aria-labelledby="outcomes-heading" className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border bg-card p-5">
                <div className="min-w-0">
                    <h1 id="outcomes-heading" className="page-title">Graduate outcomes</h1>
                    <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
                        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                        Verified graduates only, in totals. Groups and counts under {MIN_GROUP} are hidden so nobody can be identified.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button asChild variant="outline"><Link href={tracerHref}><ClipboardList className="mr-1.5 h-4 w-4" aria-hidden="true" />Tracer results</Link></Button>
                    <Button asChild variant="outline">
                        <a href="/api/reports/employment.csv" download><Download className="mr-1.5 h-4 w-4" aria-hidden="true" />Employment CSV</a>
                    </Button>
                </div>
            </section>

            <ul aria-label="Key figures" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Tile label="Verified graduates" value={shown(graduates.length)} />
                <Tile label="Employed" value={overall.hidden ? "–" : `${percentOf(overall.employed, overall.answered)}%`}
                    hint={overall.hidden ? `Shown from ${MIN_GROUP} answers` : `of ${overall.answered} with an employment status; includes self-employed`} />
                <Tile label="Employed in a field related to their degree" value={overall.hidden ? "–" : `${percentOf(overall.related, overall.answered)}%`} />
                <Tile label="Tracer survey response rate" value={tracerHidden ? "–" : `${percentOf(coverage.responded, coverage.alumni)}%`}
                    hint={tracerHidden ? `Shown from ${MIN_GROUP} responses` : `${shown(coverage.responded)} of ${shown(coverage.alumni)}`} />
            </ul>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <Section id="by-batch" title="Employment by batch" description="From each graduate's current employment status (sign-up details, kept up to date by the tracer survey).">
                    <EmploymentTable caption="Employment by graduation year" groupLabel="Batch" groups={employment.byBatch} />
                </Section>
                <Section id="by-program" title="Employment by degree program">
                    <EmploymentTable caption="Employment by degree program" groupLabel="Degree program" groups={employment.byProgram} />
                </Section>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <Section id="status" title="Employment status">
                    <Bars rows={suppressDistribution(statusDistribution(graduates))} total={graduates.length} minGroup={MIN_GROUP} />
                </Section>
                <Section id="programs" title="Graduates by degree program">
                    <Bars rows={suppressDistribution(distribution(graduates, (row) => row.program ?? "Program not given"))} total={graduates.length} minGroup={MIN_GROUP} />
                </Section>
            </div>

            <Section id="gaps" title="Most common priority gaps"
                description={<>How many graduates have each gap among the first five of their own gap report. Each graduate is compared with the open jobs in their career interests (or their 10 best matches if they chose none), so the list shows what stands between graduates and the careers they want. Use it to plan trainings and to discuss curriculum relevance.</>}
                actions={<Button asChild variant="outline" size="sm">
                    <a href={`/api/reports/gaps.csv${program ? `?program=${encodeURIComponent(program)}` : ""}`} download><Download className="mr-1.5 h-4 w-4" aria-hidden="true" />This list as CSV</a>
                </Button>}>
                <form method="get" className="mb-4 flex flex-wrap items-end gap-2">
                    <div className="min-w-[14rem] space-y-1">
                        <label htmlFor="program" className="text-sm font-medium">Degree program</label>
                        <select id="program" name="program" defaultValue={program ?? ""} className={inputClass}>
                            <option value="">All programs</option>
                            {programs.map((p) => <option key={p}>{p}</option>)}
                        </select>
                    </div>
                    <Button type="submit" variant="outline">Show</Button>
                </form>
                {!gaps.enough ? (
                    <p role="status" className="text-sm text-muted-foreground">
                        Fewer than {MIN_GROUP} graduates {program ? "in this program " : ""}have open jobs to compare with, so nothing is shown.
                    </p>
                ) : gaps.rows.length === 0 ? (
                    <p role="status" className="text-sm text-muted-foreground">
                        No gap is shared by {MIN_GROUP} or more of the {gaps.compared} graduates compared{gaps.hidden ? ` (${gaps.hidden} smaller gap${gaps.hidden === 1 ? "" : "s"} hidden)` : ""}.
                    </p>
                ) : (
                    <>
                        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={`Most common priority gaps${program ? ` for ${program}` : ""}`}>
                            <table className="w-full min-w-[32rem] text-sm">
                                <caption className="sr-only">Most common priority gaps{program ? ` for ${program}` : ""}</caption>
                                <thead>
                                    <tr className="border-b text-left text-xs text-muted-foreground">
                                        <th scope="col" className="py-2 pr-3 font-medium">Gap</th>
                                        <th scope="col" className="py-2 pr-3 font-medium">Type</th>
                                        <th scope="col" className="w-1/4 py-2 pr-3"><span className="sr-only">Share</span></th>
                                        <th scope="col" className="py-2 text-right font-medium">Graduates</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {gaps.rows.map((gap) => (
                                        <tr key={gap.key}>
                                            <th scope="row" className="py-2 pr-3 text-left font-medium">{gap.label}</th>
                                            <td className="py-2 pr-3"><span className={gap.type === "Required credential" ? "text-unmet" : "text-muted-foreground"}>{gap.type}</span></td>
                                            <td className="py-2 pr-3" aria-hidden="true">
                                                <span className="block h-2.5 overflow-hidden rounded-full bg-muted">
                                                    <span className="block h-full rounded-full bg-primary" style={{ width: `${percentOf(gap.graduates, top)}%` }} />
                                                </span>
                                            </td>
                                            <td className="tabular py-2 text-right">{gap.graduates} of {gaps.compared}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        {gaps.hidden > 0 && <p className="mt-2 text-xs text-muted-foreground">{gaps.hidden} gap{gaps.hidden === 1 ? "" : "s"} shared by fewer than {MIN_GROUP} graduates {gaps.hidden === 1 ? "is" : "are"} hidden.</p>}
                    </>
                )}
            </Section>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <Section id="development" title="Development plans" description="Graduates turn a job's gaps into steps with target dates.">
                    <dl className="divide-y text-sm">
                        <div className="flex justify-between gap-4 py-2"><dt>Graduates with a plan</dt><dd className="tabular font-medium">{shown(plans.graduates)}</dd></div>
                        <div className="flex justify-between gap-4 py-2"><dt>Steps done</dt><dd className="tabular font-medium">{shown(plans.done)}</dd></div>
                        <div className="flex justify-between gap-4 py-2"><dt>Steps in progress</dt><dd className="tabular font-medium">{shown(plans.doing)}</dd></div>
                        <div className="flex justify-between gap-4 py-2"><dt>Steps not started</dt><dd className="tabular font-medium">{shown(plans.todo)}</dd></div>
                        <div className="flex justify-between gap-4 py-2"><dt>Steps skipped</dt><dd className="tabular font-medium">{shown(plans.skipped)}</dd></div>
                    </dl>
                </Section>
                <Section id="applications" title="Applications through Skillbridge" description="Withdrawn applications are left out.">
                    <dl className="divide-y text-sm">
                        <div className="flex justify-between gap-4 py-2"><dt>Applications</dt><dd className="tabular font-medium">{shown(applications.total)}</dd></div>
                        <div className="flex justify-between gap-4 py-2"><dt>Graduates who applied</dt><dd className="tabular font-medium">{shown(applications.graduates)}</dd></div>
                        {applications.byStatus.map((row, index) => (
                            <div key={row.status} className="flex justify-between gap-4 py-2">
                                <dt>{row.label}</dt>
                                <dd className="tabular font-medium">{secondaryAppStatus.has(index) ? "hidden for privacy" : shown(row.n)}</dd>
                            </div>
                        ))}
                    </dl>
                </Section>
            </div>

            {extra}
        </div>
    );
}

export default OutcomesReport;
