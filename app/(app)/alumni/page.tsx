import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SearchX } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import { inputClass } from "@/components/forms/FormField";
import ConnectButton from "@/components/network/ConnectButton";
import PersonCard from "@/components/network/PersonCard";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CAREER_AREAS, isCommunityRole } from "@/lib/constants";
import { parsePage, parsePositiveInt } from "@/lib/forms";
import { getViewer } from "@/lib/viewer";
import { connectionState } from "@/models/connection.model";
import { directoryBatches, directoryPrograms, searchAlumni } from "@/models/directory.model";

export const metadata: Metadata = { title: "Graduate directory" };

type Params = { q?: string, batch?: string, spec?: string, area?: string, company?: string, location?: string, page?: string };

const pick = (value: string | undefined, allowed: readonly string[]) => (value && allowed.includes(value) ? value : undefined);

export default async function AlumniDirectoryPage({ searchParams }: { searchParams: Params }) {
    const viewer = await getViewer();
    if (!isCommunityRole(viewer.role)) notFound();
    const [programs, batches] = await Promise.all([directoryPrograms(), directoryBatches()]);
    const filters = {
        q: searchParams.q?.trim().slice(0, 100) || undefined,
        gradYear: parsePositiveInt(searchParams.batch) ?? undefined,
        program: pick(searchParams.spec, programs),
        area: pick(searchParams.area, CAREER_AREAS),
        company: searchParams.company?.trim().slice(0, 100) || undefined,
        location: searchParams.location?.trim().slice(0, 100) || undefined,
        page: parsePage(searchParams.page),
    };
    const { people, total, page, pageCount } = await searchAlumni(filters);
    const connections = viewer.role === "alumni"
        ? new Map(await Promise.all(people.filter((p) => p.id !== viewer.id).map(async (p) => [p.id, await connectionState(viewer.id, p.id)] as const)))
        : new Map();
    const pageLink = (target: number) => `/alumni?${new URLSearchParams({ ...Object.fromEntries(Object.entries(searchParams).filter(([, v]) => v)), page: String(target) })}`;
    const filtered = Object.entries(filters).some(([key, value]) => key !== "page" && value);

    return (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
            <aside aria-label="Filters" className="px-1 lg:px-0">
                <form method="get" className="space-y-3 rounded-2xl border bg-card p-4" role="search">
                    <h2 className="font-semibold">Find graduates</h2>
                    <div className="space-y-1">
                        <label htmlFor="q" className="text-sm font-medium">Name or headline</label>
                        <input id="q" name="q" type="search" defaultValue={filters.q} className={inputClass} />
                    </div>
                    <div className="space-y-1">
                        <label htmlFor="batch" className="text-sm font-medium">Batch</label>
                        <select id="batch" name="batch" defaultValue={filters.gradYear ?? ""} className={inputClass}>
                            <option value="">Any batch</option>
                            {batches.map((year) => <option key={year} value={year}>{year}</option>)}
                        </select>
                    </div>
                    <div className="space-y-1">
                        <label htmlFor="spec" className="text-sm font-medium">Degree program</label>
                        <select id="spec" name="spec" defaultValue={filters.program ?? ""} className={inputClass}>
                            <option value="">Any program</option>
                            {programs.map((program) => <option key={program}>{program}</option>)}
                        </select>
                    </div>
                    <div className="space-y-1">
                        <label htmlFor="area" className="text-sm font-medium">Career area</label>
                        <select id="area" name="area" defaultValue={filters.area ?? ""} className={inputClass}>
                            <option value="">Any area</option>
                            {CAREER_AREAS.map((area) => <option key={area}>{area}</option>)}
                        </select>
                    </div>
                    <div className="space-y-1">
                        <label htmlFor="company" className="text-sm font-medium">Company</label>
                        <input id="company" name="company" defaultValue={filters.company} className={inputClass} />
                    </div>
                    <div className="space-y-1">
                        <label htmlFor="location" className="text-sm font-medium">Location</label>
                        <input id="location" name="location" defaultValue={filters.location} placeholder="e.g. Bulacan" className={inputClass} />
                    </div>
                    <div className="flex gap-2 pt-1">
                        <Button type="submit" className="flex-1">Search</Button>
                        {filtered && <Button asChild variant="ghost"><Link href="/alumni">Clear</Link></Button>}
                    </div>
                </form>
            </aside>

            <section aria-labelledby="results-heading" className="min-w-0">
                <div className="mb-3">
                    <h1 id="results-heading" className="page-title">Graduate directory</h1>
                    <p className="text-sm text-muted-foreground" role="status">{total} verified alumn{total === 1 ? "us" : "i"}{filtered ? " match your search" : ""}</p>
                </div>
                {people.length === 0 ? (
                    <Card>
                        <EmptyState icon={SearchX} title="No one matches" action={<Button asChild variant="outline"><Link href="/alumni">Clear the filters</Link></Button>}>
                            Try fewer filters or a shorter name.
                        </EmptyState>
                    </Card>
                ) : (
                    <Card className="px-4">
                        <ul className="divide-y">
                            {people.map((person) => (
                                <li key={person.id}>
                                    <PersonCard person={person} detail={[person.currentJob, person.location].filter(Boolean).join(" · ") || null}
                                        actions={viewer.role === "alumni" && person.id !== viewer.id
                                            ? <ConnectButton targetId={person.id} connection={connections.get(person.id)!} canConnect={viewer.status === "active"} />
                                            : undefined} />
                                </li>
                            ))}
                        </ul>
                    </Card>
                )}
                {pageCount > 1 && (
                    <nav aria-label="Pages" className="mt-4 flex items-center justify-center gap-3 text-sm">
                        {page > 1 ? <Link href={pageLink(page - 1)} className="font-semibold text-primary">Previous</Link> : <span className="text-muted-foreground">Previous</span>}
                        <span className="tabular">Page {page} of {pageCount}</span>
                        {page < pageCount ? <Link href={pageLink(page + 1)} className="font-semibold text-primary">Next</Link> : <span className="text-muted-foreground">Next</span>}
                    </nav>
                )}
            </section>
        </div>
    );
}
