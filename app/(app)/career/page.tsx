import type { Metadata } from "next";
import Link from "next/link";
import NotFoundCard from "@/components/layout/NotFoundCard";
import { BriefcaseBusiness, CalendarClock, ClipboardList, Compass, FileText, FlaskConical, HeartHandshake, MailOpen, Route, Sparkles, Target } from "lucide-react";
import { buildGapReport, jobsInScope } from "@/lib/gap-report";
import { getFeedback, hasAnsweredACheck, hasResearchConsent } from "@/models/evaluation.model";
import OpenToWorkSwitch from "@/components/career/OpenToWorkSwitch";
import JobCard from "@/components/jobs/JobCard";
import PageHeader from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { APPLICATION_STATUSES } from "@/lib/constants";
import { rankedJobsFor } from "@/lib/jobs";
import { planProgress } from "@/lib/planner";
import { profileStrength } from "@/lib/profile-strength";
import { dayLabel, fullDateTime, timeAgo } from "@/lib/relative-time";
import { getViewer } from "@/lib/viewer";
import { getTracerResponse } from "@/models/campus.model";
import { isOpenToWork, listInvitesFor } from "@/models/hiring.model";
import { listApplicationsByApplicant, listOpenJobs, loadCandidate, loadMatchWeights, requirementsOf } from "@/models/job.model";
import { listMentorshipsFor, nextSession } from "@/models/mentorship.model";
import { listPlans } from "@/models/plan.model";
import { getFullProfile } from "@/models/profile.model";

export const metadata: Metadata = { title: "My career" };

const Panel = ({ id, title, icon: Icon, action, children }: { id: string, title: string, icon: typeof Compass, action?: React.ReactNode, children: React.ReactNode }) => (
    <section aria-labelledby={id} className="rounded-2xl border bg-card p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
            <h2 id={id} className="section-title flex items-center gap-2"><Icon className="h-4 w-4 text-primary" aria-hidden="true" />{title}</h2>
            {action}
        </div>
        {children}
    </section>
);

const more = (href: string, label: string) => <Link href={href} className="text-sm font-semibold text-primary underline-offset-2 hover:underline">{label}</Link>;

// graduates only: where their career stands, and what to do next
export default async function CareerPage() {
    const viewer = await getViewer();
    // also checked here: moving between pages inside the app does not re-run the shared layout
    if (viewer.role !== "alumni") return <NotFoundCard />;
    const [
        fullProfile, rankedJobs, invites, allApplications, plans, allMentorships, tracer, openToWork,
        weights, candidate, openJobs, inEvaluation,
    ] = await Promise.all([
        getFullProfile(viewer),
        rankedJobsFor(viewer.id),
        listInvitesFor(viewer.id),
        listApplicationsByApplicant(viewer.id),
        listPlans(viewer.id),
        listMentorshipsFor(viewer.id),
        getTracerResponse(viewer.id),
        isOpenToWork(viewer.id),
        loadMatchWeights(),
        loadCandidate(viewer.id),
        listOpenJobs({}, 1000),
        hasResearchConsent(viewer.id),
    ]);
    const strength = profileStrength("alumni", fullProfile);
    const topMatches = rankedJobs.slice(0, 3);
    const applications = allApplications.filter((application) => !application.withdrawnAt);
    const mentorships = allMentorships.filter((m) => m.status === "accepted" || m.status === "pending");
    const verified = viewer.status === "active";
    // the gap report across the jobs the graduate wants (their career interests, or else their best matches)
    const open = openJobs.map((job) => ({ job, title: job.title, requirements: requirementsOf(job) }));
    const inScope = jobsInScope(candidate, open, weights);
    const gaps = buildGapReport(candidate, inScope, weights);
    const scopeLabel = inScope.some(({ job }) => candidate.interests.includes(job.careerArea)) ? "your career interests" : "your best matches";
    const [checked, feedbackRow, nextSessions] = await Promise.all([
        inEvaluation ? hasAnsweredACheck(viewer.id) : Promise.resolve(false),
        inEvaluation ? getFeedback(viewer.id) : Promise.resolve(undefined),
        Promise.all(mentorships.filter((m) => m.status === "accepted").map(async (m) => [m.id, await nextSession(m.id)] as const)),
    ]);
    const questionnaire = inEvaluation && !!feedbackRow;
    const nextByMentorship = new Map(nextSessions);

    return (
        <div className="space-y-4">
            <PageHeader id="career-heading" className="mb-2" title="My career"
                description={<>
                    {viewer.program ? `${viewer.program}, class of ${viewer.gradYear}` : "Graduate"}
                    {tracer && `. ${tracer.employmentStatus}.`}
                </>} />

            {/* the two things to keep up to date: a complete profile, and whether employers may find you */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <section aria-labelledby="checklist-heading" className="rounded-2xl border bg-card p-5">
                    <div className="mb-3 flex items-baseline justify-between gap-2">
                        <h2 id="checklist-heading" className="section-title">Profile checklist</h2>
                        <span className="tabular text-sm font-semibold">{strength.percent}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Profile checklist progress" aria-valuenow={strength.percent} aria-valuemin={0} aria-valuemax={100}>
                        <div className="h-full rounded-full bg-primary" style={{ width: `${strength.percent}%` }} />
                    </div>
                    {strength.percent < 100 ? (
                        <p className="mt-3 text-sm text-muted-foreground">
                            Next: {strength.items.find((item) => !item.done)?.label}.{" "}
                            <Link href={`/u/${viewer.slug}`} className="font-medium text-primary underline-offset-2 hover:underline">Edit profile</Link>
                        </p>
                    ) : (
                        <p className="mt-3 text-sm text-muted-foreground">Your profile is complete. Keep it current as your work changes.</p>
                    )}
                </section>
                <section aria-labelledby="open-heading" className="rounded-2xl border bg-card p-5">
                    <h2 id="open-heading" className="section-title flex items-center gap-2"><Sparkles className="h-4 w-4 text-gold" aria-hidden="true" />Open to opportunities</h2>
                    <p className="mb-3 mt-1 text-sm text-muted-foreground">When on, verified employers can find you in their candidate search and invite you to apply. They see your profile and match, never your private preferences.</p>
                    <OpenToWorkSwitch open={openToWork} canUse={verified} />
                    {!verified && <p className="mt-2 text-xs text-muted-foreground">Available once career services verifies you.</p>}
                </section>
            </div>

            {invites.length > 0 && (
                <Panel id="invites-heading" title="Employers invited you" icon={MailOpen}>
                    <ul className="divide-y">
                        {invites.map((invite) => (
                            <li key={invite.jobId} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                                <div>
                                    <Link href={`/jobs/${invite.jobId}`} className="font-medium text-primary underline-offset-2 hover:underline">{invite.title}</Link>
                                    <p className="text-xs text-muted-foreground">{invite.orgName} · invited {timeAgo(invite.createdAt)}</p>
                                </div>
                                {invite.applied ? <Badge variant="secondary">Applied</Badge>
                                    : <Button asChild size="sm"><Link href={`/jobs/${invite.jobId}`}>View and apply</Link></Button>}
                            </li>
                        ))}
                    </ul>
                </Panel>
            )}

            <Panel id="gaps-heading" title="What to work on next" icon={Target}>
                {gaps.jobs.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No open jobs to compare with right now.</p>
                ) : gaps.rows.length === 0 ? (
                    <p className="text-sm text-muted-foreground">You meet every listed requirement of {gaps.jobs.length === 1 ? "the job" : `all ${gaps.jobs.length} jobs`} in {scopeLabel}. Well done!</p>
                ) : (
                    <>
                        <p className="text-sm text-muted-foreground">
                            Across {gaps.jobs.length} job{gaps.jobs.length === 1 ? "" : "s"} in {scopeLabel}, your average match is <strong className="tabular text-foreground">{gaps.averageNow}%</strong>.
                            {gaps.averageAfterTop3 > gaps.averageNow && <> Meeting the first {Math.min(3, gaps.rows.length)} below would raise it to about <strong className="tabular text-foreground">{gaps.averageAfterTop3}%</strong>.</>}
                        </p>
                        <ol className="mt-3 grid gap-2 md:grid-cols-3">
                            {gaps.rows.slice(0, 3).map((row, i) => (
                                <li key={row.key} className="rounded-md bg-muted/60 p-3 text-sm">
                                    <p className="font-medium"><span className="tabular text-muted-foreground">{i + 1}. </span>{row.label}</p>
                                    <p className={row.type === "Required credential" ? "text-xs font-medium text-unmet" : "text-xs text-muted-foreground"}>{row.type}</p>
                                    <p className="tabular mt-1 text-xs text-muted-foreground">
                                        Needed by {row.jobs} of {gaps.jobs.length} · +{row.averageGain} points on average{row.unblocks > 0 && ` · opens ${row.unblocks} job${row.unblocks === 1 ? "" : "s"} you cannot apply for yet`}
                                    </p>
                                </li>
                            ))}
                        </ol>
                        <p className="mt-2 text-xs text-muted-foreground">
                            Open a job and choose &ldquo;See your skill gap&rdquo; to turn its gaps into a plan.
                            {gaps.unknowns.length > 0 && ` Some requirements could not be checked yet: ${gaps.unknowns[0].replace(/\.$/, "")}.`}
                        </p>
                    </>
                )}
            </Panel>

            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
                <Panel id="matches-heading" title="Your best matches" icon={BriefcaseBusiness} action={more("/jobs", "All jobs")}>
                    {topMatches.length === 0 ? <p className="text-sm text-muted-foreground">No open jobs right now.</p> : (
                        <div className="divide-y">{topMatches.map(({ job, match }) => <div key={job.id}><JobCard job={job} match={match} /></div>)}</div>
                    )}
                </Panel>

                <div className="space-y-4">
                    <Panel id="applications-heading" title="Applications" icon={FileText} action={more("/applications", "See all")}>
                        {applications.length === 0 ? <p className="text-sm text-muted-foreground">You have not applied yet. Start with your best matches.</p> : (
                            <ul className="flex flex-wrap gap-2">
                                {Object.entries(APPLICATION_STATUSES).map(([status, label]) => {
                                    const n = applications.filter((application) => application.status === status).length;
                                    return n > 0 && <li key={status}><Badge variant={status === "hired" ? "default" : "secondary"} className="font-normal">{label}: {n}</Badge></li>;
                                })}
                            </ul>
                        )}
                    </Panel>

                    <Panel id="plans-heading" title="Development plans" icon={Route} action={more("/plans", "See all")}>
                        {plans.length === 0 ? <p className="text-sm text-muted-foreground">Open a job, choose &ldquo;See your skill gap&rdquo;, then make a plan.</p> : (
                            <ul className="space-y-2">
                                {plans.slice(0, 3).map((plan) => {
                                    const progress = planProgress(plan.items);
                                    return (
                                        <li key={plan.id}>
                                            <div className="flex justify-between gap-2 text-sm">
                                                <Link href={`/plans/${plan.id}`} className="truncate font-medium underline-offset-2 hover:underline">{plan.title}</Link>
                                                <span className="tabular shrink-0 text-muted-foreground">{progress.done}/{progress.total}</span>
                                            </div>
                                            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true"><div className="h-full rounded-full bg-primary" style={{ width: `${progress.percent}%` }} /></div>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </Panel>

                    <Panel id="mentorship-heading" title="Mentorship" icon={HeartHandshake} action={more("/mentorship", "Open")}>
                        {mentorships.length === 0 ? (
                            <p className="text-sm text-muted-foreground">Learn from a graduate who has walked the path. <Link href="/mentorship/find" className="font-medium text-primary underline-offset-2 hover:underline">Find a mentor</Link></p>
                        ) : (
                            <ul className="space-y-2 text-sm">
                                {mentorships.map((m) => {
                                    const other = m.mentorId === viewer.id ? m.mentee : m.mentor;
                                    const next = nextByMentorship.get(m.id);
                                    return (
                                        <li key={m.id}>
                                            <Link href={`/mentorship/${m.id}`} className="font-medium underline-offset-2 hover:underline">{other.firstName} {other.lastName}</Link>
                                            <span className="text-muted-foreground"> · {m.mentorId === viewer.id ? "your mentee" : "your mentor"}{m.status === "pending" && " (waiting for reply)"}</span>
                                            {next && <p className="flex items-center gap-1 text-xs text-muted-foreground"><CalendarClock className="h-3 w-3" aria-hidden="true" />Next session {fullDateTime(next.scheduledAt)}</p>}
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </Panel>

                    <Panel id="tracer-heading" title="Graduate tracer survey" icon={ClipboardList}>
                        <p className="mb-2 text-sm text-muted-foreground">{tracer ? `Last updated: ${dayLabel(tracer.updatedAt)}. Keep it up to date when your work changes.` : "Not answered yet. It takes about 5 minutes and helps your school plan."}</p>
                        <Button asChild size="sm" variant={tracer ? "outline" : "default"}><Link href="/tracer">{tracer ? "Update my answers" : "Answer the survey"}</Link></Button>
                    </Panel>

                    <Panel id="evaluation-heading" title="Skillbridge evaluation" icon={FlaskConical}>
                        {inEvaluation ? (
                            <ul className="space-y-1.5 text-sm">
                                <li className={checked ? "text-muted-foreground" : ""}>{checked ? "Done: " : "To do: "}answer the check under &ldquo;Why this match&rdquo; on <Link href="/jobs" className="font-medium text-primary underline-offset-2 hover:underline">a job</Link></li>
                                <li className={questionnaire ? "text-muted-foreground" : ""}>{questionnaire ? "Done: " : "To do: "}send the <Link href="/career/feedback" className="font-medium text-primary underline-offset-2 hover:underline">questionnaire</Link></li>
                            </ul>
                        ) : (
                            <p className="text-sm text-muted-foreground">
                                Help find out whether Skillbridge suggests the right jobs. Optional, anonymous in the results.{" "}
                                <Link href="/settings#evaluation" className="font-medium text-primary underline-offset-2 hover:underline">Read more</Link>
                            </p>
                        )}
                    </Panel>
                </div>
            </div>
        </div>
    );
}
