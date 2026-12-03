import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Bookmark, BriefcaseBusiness, FileText, History, LayoutDashboard, Plus, SearchX, ShieldCheck, Sparkles, UserSearch } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import ActionButton from "@/components/forms/ActionButton";
import { inputClass } from "@/components/forms/FormField";
import FilterPanel from "@/components/jobs/FilterPanel";
import JobCard from "@/components/jobs/JobCard";
import PageHeader from "@/components/layout/PageHeader";
import SaveJobButton from "@/components/jobs/SaveJobButton";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { clearJobSearchHistoryAction } from "@/lib/actions/jobs";
import { CAREER_AREAS, JOB_TYPES, REGIONS, WORK_MODES, isCommunityRole } from "@/lib/constants";
import { rankedJobsFor, searchBasedJobsFor } from "@/lib/jobs";
import { getViewerOrGuest } from "@/lib/viewer";
import { listOpenJobs, listSavedJobIds, type JobFilters } from "@/models/job.model";
import { recordJobSearch } from "@/models/jobSearch.model";
import { listCatalogueSkills } from "@/models/skill.model";

export const metadata: Metadata = { title: "Jobs" };

type Params = { q?: string, area?: string, region?: string, type?: string, mode?: string, skill?: string };

const pick = (value: string | undefined, allowed: readonly string[]) => (value && allowed.includes(value) ? value : undefined);

export default async function JobsPage({ searchParams }: { searchParams: Params }) {
    const viewer = await getViewerOrGuest();
    if (viewer && !isCommunityRole(viewer.role)) notFound();
    const catalogue = await listCatalogueSkills();
    const filters: JobFilters = {
        q: searchParams.q?.trim().slice(0, 100) || undefined,
        area: pick(searchParams.area, CAREER_AREAS),
        region: pick(searchParams.region, REGIONS),
        jobType: pick(searchParams.type, Object.keys(JOB_TYPES)),
        workMode: pick(searchParams.mode, Object.keys(WORK_MODES)),
        skillId: catalogue.find((skill) => String(skill.id) === searchParams.skill)?.id,
    };
    const filtered = Object.values(filters).some(Boolean);
    const guest = viewer === null;
    const isAlumni = viewer?.role === "alumni";
    const [ranked, unranked, savedIds] = await Promise.all([
        isAlumni ? rankedJobsFor(viewer.id, filters) : Promise.resolve(null),
        isAlumni ? Promise.resolve(null) : listOpenJobs(filters),
        viewer ? listSavedJobIds(viewer.id) : Promise.resolve([]),
        isAlumni && filtered ? recordJobSearch(viewer.id, filters) : Promise.resolve(false),
    ]);
    const results = ranked ?? (unranked ?? []).map((job) => ({ job, match: undefined }));
    const skillNames = new Map(catalogue.map((skill) => [skill.id, skill.name]));
    const searchRecommendations = isAlumni && !filtered && ranked
        ? await searchBasedJobsFor(viewer.id, ranked, skillNames)
        : [];
    const saved = new Set(savedIds);
    const canPost = viewer?.role === "employer" && viewer.status === "active";

    const activeFilters = Object.values(filters).filter(Boolean).length;
    const linkClass = "flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 font-medium transition-colors hover:bg-muted";

    return (
        <>
        <PageHeader id="jobs-heading" title={isAlumni && !filtered ? "Recommended for you" : "Jobs"}
            description={
                <p role="status">
                    {results.length} open job{results.length === 1 ? "" : "s"}{filtered ? ` match${results.length === 1 ? "es" : ""} your search` : ""}
                    {isAlumni && ", ranked by how well you match"}
                </p>
            }
            actions={canPost ? <Button asChild><Link href="/jobs/new"><Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />Post a job</Link></Button> : undefined} />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-6">
            <aside aria-label="Job tools" className="space-y-3 lg:sticky lg:top-24 lg:self-start">
                {/* phones: the links sit side by side above the results; computers: a list in the side column */}
                <nav aria-label="Your jobs" className="flex gap-1 overflow-x-auto rounded-2xl border bg-card p-1.5 text-sm lg:block lg:p-2">
                    {viewer?.role === "employer" ? (
                        <>
                            <Link href="/hiring" className={linkClass}><LayoutDashboard className="h-4 w-4 text-primary" aria-hidden="true" />Hiring dashboard</Link>
                            <Link href="/hiring/candidates" className={linkClass}><UserSearch className="h-4 w-4 text-primary" aria-hidden="true" />Find candidates</Link>
                        </>
                    ) : viewer?.role === "admin" ? (
                        <Link href="/admin/jobs" className={linkClass}><ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />Moderate jobs</Link>
                    ) : (
                        <>
                            <Link href="/jobs/saved" className={linkClass}><Bookmark className="h-4 w-4 text-primary" aria-hidden="true" />Saved jobs</Link>
                            <Link href="/applications" className={linkClass}><FileText className="h-4 w-4 text-primary" aria-hidden="true" />My applications</Link>
                        </>
                    )}
                </nav>
                {guest && (
                    <div className="rounded-2xl border bg-card p-4 text-sm">
                        <p className="flex items-center gap-2 font-semibold"><Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />See how you match</p>
                        <p className="mt-1 text-muted-foreground">Members see every job ranked by how well their skills, licences and experience fit.</p>
                        <Button asChild size="sm" className="mt-3 w-full"><Link href="/signup">Create a free account</Link></Button>
                    </div>
                )}
                <FilterPanel activeCount={activeFilters}>
                <form method="get" role="search" aria-label="Search jobs" className="space-y-3 rounded-2xl border bg-card p-4">
                    <h2 className="section-title hidden lg:block">Search jobs</h2>
                    <div className="space-y-1">
                        <label htmlFor="q" className="text-sm font-medium">Keyword</label>
                        <input id="q" name="q" type="search" defaultValue={filters.q} placeholder="Title, company, duties" className={inputClass} />
                    </div>
                    <div className="space-y-1">
                        <label htmlFor="area" className="text-sm font-medium">Career area</label>
                        <select id="area" name="area" defaultValue={filters.area ?? ""} className={inputClass}>
                            <option value="">Any area</option>{CAREER_AREAS.map((area) => <option key={area}>{area}</option>)}
                        </select>
                    </div>
                    <div className="space-y-1">
                        <label htmlFor="region" className="text-sm font-medium">Location</label>
                        <select id="region" name="region" defaultValue={filters.region ?? ""} className={inputClass}>
                            <option value="">Anywhere</option>{REGIONS.map((region) => <option key={region}>{region}</option>)}
                        </select>
                    </div>
                    <div className="space-y-1">
                        <label htmlFor="type" className="text-sm font-medium">Type</label>
                        <select id="type" name="type" defaultValue={filters.jobType ?? ""} className={inputClass}>
                            <option value="">Any type</option>{Object.entries(JOB_TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                    </div>
                    <div className="space-y-1">
                        <label htmlFor="mode" className="text-sm font-medium">Work mode</label>
                        <select id="mode" name="mode" defaultValue={filters.workMode ?? ""} className={inputClass}>
                            <option value="">Any</option>{Object.entries(WORK_MODES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                    </div>
                    <div className="space-y-1">
                        <label htmlFor="skill" className="text-sm font-medium">Skill</label>
                        <select id="skill" name="skill" defaultValue={filters.skillId ?? ""} className={inputClass}>
                            <option value="">Any skill</option>{catalogue.map((skill) => <option key={skill.id} value={skill.id}>{skill.name}</option>)}
                        </select>
                    </div>
                    <div className="flex gap-2 pt-1">
                        <Button type="submit" className="flex-1">Search</Button>
                        {filtered && <Button asChild variant="ghost"><Link href="/jobs">Clear</Link></Button>}
                    </div>
                </form>
                </FilterPanel>
            </aside>

            <div className="min-w-0 space-y-6">
                {searchRecommendations.length > 0 && viewer && (
                    <section aria-labelledby="search-recs-heading" className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <h2 id="search-recs-heading" className="flex items-center gap-2 text-base font-semibold">
                                    <History className="h-4 w-4 text-primary" aria-hidden="true" />
                                    Based on your recent searches
                                </h2>
                                <p className="text-xs text-muted-foreground">
                                    Jobs matching your recent keywords and filters, with newer searches weighted higher.
                                </p>
                            </div>
                            <ActionButton action={clearJobSearchHistoryAction} variant="ghost" size="sm" pendingText="Clearing...">
                                Clear history
                            </ActionButton>
                        </div>
                        <Card className="px-4">
                            <ul className="divide-y">
                                {searchRecommendations.map(({ job, match, reason }) => (
                                    <li key={job.id}>
                                        <JobCard job={job} match={match} reason={reason}
                                            extra={job.posterId !== viewer.id && <SaveJobButton jobId={job.id} saved={saved.has(job.id)} />} />
                                    </li>
                                ))}
                            </ul>
                        </Card>
                    </section>
                )}

                <section aria-labelledby={searchRecommendations.length > 0 ? "all-jobs-heading" : "jobs-heading"} className="min-w-0 space-y-2">
                    {searchRecommendations.length > 0 && (
                        <h2 id="all-jobs-heading" className="text-base font-semibold">All recommended jobs</h2>
                    )}
                    {results.length === 0 ? (
                        <Card>
                            <EmptyState icon={filtered ? SearchX : BriefcaseBusiness} title={filtered ? "No jobs match" : "No open jobs yet"}
                                action={filtered ? <Button asChild variant="outline"><Link href="/jobs">Clear the filters</Link></Button> : undefined}>
                                {filtered ? "Try fewer filters or another keyword." : "New jobs from verified employers will show here."}
                            </EmptyState>
                        </Card>
                    ) : (
                        <Card className="px-4">
                            <ul className="divide-y">
                                {results.map(({ job, match }) => (
                                    <li key={job.id}>
                                        <JobCard job={job} match={match}
                                            extra={(guest || (isAlumni && job.posterId !== viewer.id)) && <SaveJobButton jobId={job.id} saved={saved.has(job.id)} />} />
                                    </li>
                                ))}
                            </ul>
                        </Card>
                    )}
                </section>
            </div>
        </div>
        </>
    );
}
