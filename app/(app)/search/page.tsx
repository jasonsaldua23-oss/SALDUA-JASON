import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Search, SearchX } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import PostCard from "@/components/feed/PostCard";
import { inputClass } from "@/components/forms/FormField";
import JobCard from "@/components/jobs/JobCard";
import PageHeader from "@/components/layout/PageHeader";
import ConnectButton from "@/components/network/ConnectButton";
import PersonCard from "@/components/network/PersonCard";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ROLE_LABELS, isCommunityRole } from "@/lib/constants";
import { matchFor } from "@/lib/jobs";
import { getViewer } from "@/lib/viewer";
import { connectionState } from "@/models/connection.model";
import { listOpenJobs } from "@/models/job.model";
import { recordJobSearch } from "@/models/jobSearch.model";
import { getPosts } from "@/models/post.model";
import { searchPeople, searchPostIds } from "@/models/search.model";

export const metadata: Metadata = { title: "Search" };

const TYPES = { all: "All", people: "People", jobs: "Jobs", posts: "Posts" } as const;
type SearchType = keyof typeof TYPES;
const PREVIEW = 3;

export default async function SearchPage({ searchParams }: { searchParams: { q?: string, type?: string } }) {
    const viewer = await getViewer();
    if (!isCommunityRole(viewer.role)) notFound();
    const q = searchParams.q?.trim().slice(0, 100) ?? "";
    const type: SearchType = searchParams.type && searchParams.type in TYPES ? searchParams.type as SearchType : "all";
    const limit = type === "all" ? PREVIEW + 1 : 30;
    const peopleLimit = type === "all" ? PREVIEW + 2 : 30;
    const href = (target: SearchType) => `/search?${new URLSearchParams({ q, ...(target === "all" ? {} : { type: target }) })}`;

    const isAlumni = viewer.role === "alumni";
    const [rawPeople, jobs, postIds] = await Promise.all([
        q && (type === "all" || type === "people") ? searchPeople(q, peopleLimit) : Promise.resolve([]),
        q && (type === "all" || type === "jobs") ? listOpenJobs({ q }, limit) : Promise.resolve([]),
        q && (type === "all" || type === "posts") ? searchPostIds(q, limit) : Promise.resolve([]),
        isAlumni && q && type === "jobs" ? recordJobSearch(viewer.id, { q }) : Promise.resolve(false),
    ]);
    const people = rawPeople.filter((person) => person.id !== viewer.id);
    const posts = postIds.length > 0 ? await getPosts(postIds, viewer.id) : [];
    const shown = <T,>(items: T[]) => (type === "all" ? items.slice(0, PREVIEW) : items);
    const more = (items: unknown[], target: SearchType, label: string) => type === "all" && items.length > PREVIEW && (
        <Link href={href(target)} className="block border-t px-4 py-3 text-center text-sm font-semibold text-primary hover:bg-muted">See all {label}</Link>
    );

    const section = (target: SearchType, title: string, count: number, body: React.ReactNode) => count > 0 && (
        <section aria-labelledby={`${target}-results`} className="overflow-hidden rounded-2xl border bg-card">
            <h2 id={`${target}-results`} className="border-b px-4 py-3 font-semibold">{title}</h2>
            {body}
        </section>
    );
    const [connections, jobMatches] = await Promise.all([
        isAlumni
            ? Promise.all(shown(people).filter((p) => p.role === "alumni").map(async (p) => [p.id, await connectionState(viewer.id, p.id)] as const)).then((entries) => new Map(entries))
            : Promise.resolve(new Map()),
        isAlumni
            ? Promise.all(shown(jobs).filter((j) => j.posterId !== viewer.id).map(async (j) => [j.id, await matchFor(viewer.id, j)] as const)).then((entries) => new Map(entries))
            : Promise.resolve(new Map()),
    ]);

    return (
        <div className="mx-auto max-w-3xl space-y-4">
            <PageHeader className="mb-2" title="Search" description="Find people, jobs and posts across Skillbridge." />
            <form method="get" role="search" className="space-y-3 rounded-2xl border bg-card p-4">
                <div className="flex gap-2">
                    <label htmlFor="search-q" className="sr-only">Search people, jobs and posts</label>
                    <input id="search-q" name="q" type="search" defaultValue={q} placeholder="Names, skills, job titles, companies, post text" className={inputClass} autoFocus={!q} />
                    {type !== "all" && <input type="hidden" name="type" value={type} />}
                    <Button type="submit"><Search className="mr-1.5 h-4 w-4" aria-hidden="true" />Search</Button>
                </div>
                {q && (
                    <nav aria-label="Result type" className="flex flex-wrap gap-2">
                        {(Object.keys(TYPES) as SearchType[]).map((target) => (
                            <Link key={target} href={href(target)} aria-current={type === target ? "page" : undefined}
                                className="rounded-lg border px-3 py-1 text-sm font-medium hover:bg-muted aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground">
                                {TYPES[target]}
                            </Link>
                        ))}
                    </nav>
                )}
            </form>

            {!q ? (
                <Card><EmptyState icon={Search} title="Search Skillbridge">Find graduates and employers, open jobs, and posts. Try a skill like “bookkeeping” or a company name.</EmptyState></Card>
            ) : people.length + jobs.length + posts.length === 0 ? (
                <Card><EmptyState icon={SearchX} title={`No results for “${q}”`}>Check the spelling, or try a shorter or more general word.</EmptyState></Card>
            ) : (
                <>
                    {section("people", "People", people.length, (
                        <>
                            <div className="divide-y px-4">
                                {shown(people).map((person) => (
                                    <div key={person.id}>
                                        <PersonCard person={person}
                                            detail={person.role === "employer" ? `${ROLE_LABELS.employer}${person.orgName ? ` · ${person.orgName}` : ""}` : person.role === "admin" ? ROLE_LABELS.admin : undefined}
                                            actions={isAlumni && person.role === "alumni" &&
                                                <ConnectButton targetId={person.id} connection={connections.get(person.id)!} canConnect={viewer.status === "active"} />} />
                                    </div>
                                ))}
                            </div>
                            {more(people, "people", "people")}
                        </>
                    ))}
                    {section("jobs", "Jobs", jobs.length, (
                        <>
                            <div className="divide-y px-4">
                                {shown(jobs).map((job) => (
                                    <div key={job.id}><JobCard job={job} match={jobMatches.get(job.id)} /></div>
                                ))}
                            </div>
                            {more(jobs, "jobs", "jobs")}
                        </>
                    ))}
                    {posts.length > 0 && (
                        <section aria-labelledby="posts-results" className="space-y-3">
                            <h2 id="posts-results" className="font-semibold">Posts</h2>
                            {shown(posts).map((post) => <div key={post.id}><PostCard post={post} viewer={viewer} /></div>)}
                            {type === "all" && posts.length > PREVIEW && (
                                <Button asChild variant="outline" className="w-full"><Link href={href("posts")}>See all posts</Link></Button>
                            )}
                        </section>
                    )}
                </>
            )}
        </div>
    );
}
