import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import NotFoundCard from "@/components/layout/NotFoundCard";
import { Award, Building2, CalendarClock, Clock, MapPin, Route, Sparkles, Wallet } from "lucide-react";
import UserAvatar from "@/components/UserAvatar";
import ReportButton from "@/components/feed/ReportButton";
import RichText from "@/components/feed/RichText";
import ActionButton from "@/components/forms/ActionButton";
import { formatDate } from "@/components/jobs/JobCard";
import MatchBreakdown from "@/components/jobs/MatchBreakdown";
import UnderstandingCheck from "@/components/evaluation/UnderstandingCheck";
import { understandingQuestions } from "@/lib/evaluation";
import { hasResearchConsent, listCheckAnswers } from "@/models/evaluation.model";
import SaveJobButton from "@/components/jobs/SaveJobButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { setJobStatusAction } from "@/lib/actions/jobs";
import { APPLICATION_STATUSES, SKILL_LEVELS, isCommunityRole } from "@/lib/constants";
import { fileUrl } from "@/lib/files";
import { parsePositiveInt } from "@/lib/forms";
import { matchFor } from "@/lib/jobs";
import { getCurrentUser } from "@/lib/auth/session";
import { timeAgo } from "@/lib/relative-time";
import { getViewerOrGuest } from "@/lib/viewer";
import { JOB_TYPES, WORK_MODES, countApplicants, findApplication, getJob, isJobOpen, listSavedJobIds } from "@/models/job.model";

export const generateMetadata = async ({ params }: { params: { id: string } }): Promise<Metadata> => {
    const viewer = await getCurrentUser();
    if (viewer && !isCommunityRole(viewer.role)) return { title: "Job" };
    const id = parsePositiveInt(params.id);
    const job = id ? await getJob(id) : undefined;
    return { title: job && !job.hiddenAt ? `${job.title} · ${job.orgName}` : "Job" };
}

export default async function JobPage({ params }: { params: { id: string } }) {
    // guests (null) see open jobs as a preview; applying, saving and reporting ask them to sign in
    const viewer = await getViewerOrGuest();
    if (viewer && !isCommunityRole(viewer.role)) notFound();
    const id = parsePositiveInt(params.id);
    const job = id ? await getJob(id) : undefined;
    if (!job) return <NotFoundCard />;

    const guest = viewer === null;
    const viewerId = viewer?.id ?? 0;
    const isPoster = job.posterId === viewerId;
    const isActiveAdmin = viewer?.role === "admin" && viewer.status === "active";
    const application = viewer ? await findApplication(job.id, viewer.id) : undefined;
    const applied = !!application && !application.withdrawnAt;
    // hidden jobs only for the poster and career services; closed ones also for people who applied
    if (job.hiddenAt && !isPoster && !isActiveAdmin) return <NotFoundCard />;
    if (!isJobOpen(job) && !isPoster && !isActiveAdmin && !application) return <NotFoundCard />;

    const open = isJobOpen(job);
    const isAlumni = viewer?.role === "alumni";
    const [match, savedIds, inEvaluation, applicantCount] = await Promise.all([
        isAlumni && !isPoster ? matchFor(viewerId, job) : Promise.resolve(undefined),
        viewer ? listSavedJobIds(viewer.id) : Promise.resolve([]),
        isAlumni ? hasResearchConsent(viewerId) : Promise.resolve(false),
        isPoster ? countApplicants(job.id) : Promise.resolve(0),
    ]);
    const saved = savedIds.includes(job.id);
    const checkAnswers = match && inEvaluation ? await listCheckAnswers(viewerId, job.id) : [];

    return (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="min-w-0 space-y-4">
                <section aria-labelledby="job-title" className="rounded-2xl border bg-card p-5">
                    <div className="flex items-start gap-3">
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md bg-secondary text-primary"><Building2 className="h-7 w-7" aria-hidden="true" /></div>
                        <div className="min-w-0">
                            <h1 id="job-title" className="page-title">{job.title}</h1>
                            <p className="font-medium">{job.orgName}</p>
                        </div>
                    </div>
                    <ul className="mt-4 grid gap-1.5 text-sm text-muted-foreground sm:grid-cols-2">
                        <li className="flex items-center gap-2"><MapPin className="h-4 w-4" aria-hidden="true" />{[job.location, job.region].filter(Boolean).join(" · ")}</li>
                        <li className="flex items-center gap-2"><Clock className="h-4 w-4" aria-hidden="true" />{JOB_TYPES[job.jobType]} · {WORK_MODES[job.workMode]}</li>
                        {job.salary && <li className="flex items-center gap-2"><Wallet className="h-4 w-4" aria-hidden="true" />{job.salary}</li>}
                        <li className="flex items-center gap-2"><CalendarClock className="h-4 w-4" aria-hidden="true" />
                            Posted {timeAgo(job.createdAt)}{job.closesOn && ` · closes ${formatDate(job.closesOn)}`}
                        </li>
                    </ul>
                    {!open && <p className="mt-3 rounded-md bg-muted px-3 py-2 text-sm font-medium">{job.hiddenAt ? "Hidden by career services." : "This job is no longer accepting applications."}</p>}

                    <div className="mt-4 flex flex-wrap gap-2">
                        {isPoster ? (
                            <>
                                <Button asChild><Link href={`/jobs/${job.id}/applicants`}>View applicants ({applicantCount})</Link></Button>
                                <Button asChild variant="outline"><Link href={`/jobs/${job.id}/edit`}>Edit</Link></Button>
                                <ActionButton action={setJobStatusAction.bind(null, job.id, job.status === "open" ? "closed" : "open")} variant="outline">
                                    {job.status === "open" ? "Close to new applicants" : "Reopen"}
                                </ActionButton>
                            </>
                        ) : (
                            <>
                                {(guest || isAlumni) && open && !applied && (guest || viewer?.status === "active"
                                    ? <Button asChild><Link href={`/jobs/${job.id}/apply`}>Apply</Link></Button>
                                    : <Button disabled>Apply</Button>)}
                                {applied && (
                                    <Button asChild variant="secondary">
                                        <Link href="/applications">Applied · {APPLICATION_STATUSES[application!.status]}</Link>
                                    </Button>
                                )}
                                {(guest || isAlumni) && <SaveJobButton jobId={job.id} saved={saved} size="default" />}
                                {isAlumni && match && (
                                    <Button asChild variant="ghost"><Link href={`/jobs/${job.id}/gap`}><Route className="mr-1.5 h-4 w-4" aria-hidden="true" />See your skill gap</Link></Button>
                                )}
                                {viewer?.role !== "admin" && <ReportButton target="job" id={job.id} label={`Report the job ${job.title}`} />}
                            </>
                        )}
                    </div>
                    {isAlumni && viewer?.status !== "active" && <p className="mt-2 text-xs text-muted-foreground">You can apply once career services verifies your account.</p>}
                </section>

                <section aria-labelledby="about-job" className="rounded-2xl border bg-card p-5">
                    <h2 id="about-job" className="mb-2 text-lg font-semibold">About the job</h2>
                    <RichText text={job.description} />
                </section>

                <section aria-labelledby="requirements" className="rounded-2xl border bg-card p-5">
                    <h2 id="requirements" className="mb-3 text-lg font-semibold">Requirements</h2>
                    <h3 className="text-sm font-semibold">Skills</h3>
                    <ul className="mb-4 mt-1 flex flex-wrap gap-2">
                        {job.skills.map((skill) => (
                            <li key={skill.skillId}>
                                <Badge variant={skill.essential ? "default" : "secondary"} className="font-normal">
                                    {skill.name} · {SKILL_LEVELS[skill.level]}{skill.essential ? "" : " (preferred)"}
                                </Badge>
                            </li>
                        ))}
                    </ul>
                    {job.credentials.length > 0 && (
                        <>
                            <h3 className="text-sm font-semibold">Certificates and licences</h3>
                            <ul className="mb-4 mt-1 space-y-1 text-sm">
                                {job.credentials.map((credential) => (
                                    <li key={credential.credentialId} className="flex items-center gap-2">
                                        <Award className="h-4 w-4 text-primary" aria-hidden="true" />{credential.name}
                                        <span className="text-xs text-muted-foreground">{credential.mandatory ? "Required" : "Preferred"}</span>
                                    </li>
                                ))}
                            </ul>
                        </>
                    )}
                    <h3 className="text-sm font-semibold">Experience</h3>
                    <p className="text-sm">{job.minYears > 0 ? `${job.minYears}+ year(s) in ${job.careerArea}` : `No minimum. Career area: ${job.careerArea}`}</p>
                </section>

                <section aria-label="Posted by" className="flex items-center gap-3 rounded-2xl border bg-card p-4">
                    <UserAvatar firstName={job.poster.firstName} lastName={job.poster.lastName} photoUrl={guest ? null : fileUrl(job.poster.photoFileId)} className="h-11 w-11 text-sm" />
                    <p className="text-sm">Posted by <Link href={`/u/${job.poster.slug}`} className="font-semibold underline-offset-2 hover:underline">{job.poster.firstName} {job.poster.lastName}</Link></p>
                </section>
            </div>

            <aside aria-label="Your match" className="space-y-4">
                {match && <MatchBreakdown match={match} />}
                {match && inEvaluation && (
                    <UnderstandingCheck jobId={job.id}
                        questions={understandingQuestions(match, `${viewerId}:${job.id}`).map(({ key, label }) => ({ key, label }))}
                        answered={checkAnswers.map((a) => ({ key: a.itemKey, label: a.itemLabel, answer: a.answer, actual: a.actual, correct: a.correct }))} />
                )}
                {match ? null : guest ? (
                    <div className="rounded-2xl border bg-card p-5 text-sm">
                        <h2 className="flex items-center gap-2 text-base font-semibold"><Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />How well do you match?</h2>
                        <p className="mt-1 text-muted-foreground">
                            Members see a score for this job and each requirement they meet, miss, or have not filled in yet, with a plan to close the gap.
                        </p>
                        <div className="mt-4 grid gap-2">
                            <Button asChild><Link href="/signup">Create a free account</Link></Button>
                            <Button asChild variant="outline"><Link href={`/login?next=${encodeURIComponent(`/jobs/${job.id}`)}`}>Sign in</Link></Button>
                        </div>
                    </div>
                ) : (
                    <div className="rounded-2xl border bg-card p-5 text-sm text-muted-foreground">
                        {isPoster ? "Applicants see how they match each requirement, and you see their match when they apply." : "Alumni see how their profile matches this job here."}
                    </div>
                )}
            </aside>
        </div>
    );
}
