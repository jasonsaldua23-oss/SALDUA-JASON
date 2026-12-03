import type { Metadata } from "next";
import Link from "next/link";
import NotFoundCard from "@/components/layout/NotFoundCard";
import { ClipboardCheck, EyeOff } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import FormMessage from "@/components/forms/FormMessage";
import { Badge } from "@/components/ui/badge";
import { getViewer } from "@/lib/viewer";
import { listCasesForReviewer } from "@/models/evaluation.model";

export const metadata: Metadata = { title: "Review cases" };

// a research reviewer's home: the blinded cases waiting for ratings
export default async function ReviewPage({ searchParams }: { searchParams: { saved?: string } }) {
    const viewer = await getViewer();
    if (viewer.role !== "reviewer") return <NotFoundCard />;
    const cases = await listCasesForReviewer(viewer.id);
    const done = cases.filter((c) => c.rated >= c.jobs).length;

    return (
        <div className="mx-auto max-w-3xl space-y-4">
            <section aria-labelledby="review-heading" className="rounded-2xl border bg-card p-5">
                <h1 id="review-heading" className="page-title">Review cases</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                    Each case is an anonymous graduate profile and a list of jobs. For each job, decide whether it is relevant for this graduate: a job they could
                    reasonably pursue now or soon, given their degree, skills, credentials, experience and interests.
                </p>
                <p className="mt-2 flex items-start gap-1.5 text-sm text-muted-foreground">
                    <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    The list mixes jobs from two methods in random order, and you are not told which suggested what, so your ratings stay unbiased.
                </p>
                <p className="mt-3 text-sm font-medium"><span className="tabular">{done}</span> of <span className="tabular">{cases.length}</span> cases rated.</p>
            </section>

            {searchParams.saved && <FormMessage ok message="Ratings saved. Thank you!" />}

            {cases.length === 0 ? (
                <div className="rounded-2xl border bg-card">
                    <EmptyState icon={ClipboardCheck} title="No cases yet">Career services creates the cases. They will be listed here.</EmptyState>
                </div>
            ) : (
                <ul aria-label="Cases" className="divide-y rounded-2xl border bg-card">
                    {cases.map((c) => {
                        const complete = c.rated >= c.jobs;
                        return (
                            <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                                <div>
                                    <p className="font-medium">Case {c.id}</p>
                                    <p className="text-sm text-muted-foreground">{c.jobs} jobs to rate</p>
                                </div>
                                <div className="flex items-center gap-3">
                                    <Badge variant={complete ? "secondary" : "outline"} className="font-normal">
                                        {complete ? "Rated" : c.rated ? `${c.rated} of ${c.jobs} rated` : "Not started"}
                                    </Badge>
                                    <Link href={`/review/${c.id}`} className="text-sm font-medium text-primary underline-offset-2 hover:underline">
                                        {complete ? "Change ratings" : "Rate"}<span className="sr-only"> case {c.id}</span>
                                    </Link>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}
