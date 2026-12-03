import type { Metadata } from "next";
import { ClipboardList, Lock } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import TracerForm from "@/components/campus/TracerForm";
import { Card } from "@/components/ui/card";
import { dayLabel } from "@/lib/relative-time";
import { STALE_DAYS } from "@/lib/tracer";
import { getViewer } from "@/lib/viewer";
import { getTracerResponse } from "@/models/campus.model";

export const metadata: Metadata = { title: "Graduate tracer survey" };

export default async function TracerPage() {
    const viewer = await getViewer();
    if (viewer.role !== "alumni") {
        return <Card className="mx-auto max-w-2xl"><EmptyState icon={Lock} title="The tracer survey is for graduates">Career services sees the results under Admin.</EmptyState></Card>;
    }
    const response = await getTracerResponse(viewer.id);
    const stale = response && Date.now() - new Date(response.updatedAt).getTime() > STALE_DAYS * 86_400_000;

    return (
        <div className="mx-auto max-w-3xl space-y-4">
            <section aria-labelledby="tracer-heading" className="rounded-2xl border bg-card p-5">
                <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary"><ClipboardList className="h-5 w-5" aria-hidden="true" /></div>
                    <div>
                        <h1 id="tracer-heading" className="page-title">Graduate tracer survey</h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Help your school and career services see where graduates go after college. Results are reported only as totals by batch and
                            program, and groups of fewer than 5 people are never shown. It takes about 5 minutes.
                        </p>
                    </div>
                </div>
                {response && (
                    <p role="status" className={`mt-4 rounded-md px-3 py-2 text-sm ${stale ? "bg-unknown/10 text-unknown" : "bg-met/10 text-met"}`}>
                        {stale ? "It has been over a year since you answered. Please check your answers are still right." : `You answered on ${dayLabel(response.submittedAt)}`}
                        {!stale && response.updatedAt !== response.submittedAt && `, last updated ${dayLabel(response.updatedAt)}`}
                        {!stale && `. Employment status: ${response.employmentStatus}. You can update your answers any time.`}
                    </p>
                )}
            </section>
            <section aria-label="Questions" className="rounded-2xl border bg-card p-5">
                <TracerForm initial={response?.answers ?? {}} />
            </section>
        </div>
    );
}
