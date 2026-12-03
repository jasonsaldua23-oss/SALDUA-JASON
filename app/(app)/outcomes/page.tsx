import type { Metadata } from "next";
import NotFoundCard from "@/components/layout/NotFoundCard";
import OutcomesReport from "@/components/reports/OutcomesReport";
import EvaluationSummary from "@/components/reports/EvaluationSummary";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Graduate outcomes" };

// faculty's home: the same totals career services sees, with no page about any one person
export default async function FacultyOutcomesPage({ searchParams }: { searchParams: { program?: string } }) {
    if ((await getViewer()).role !== "faculty") return <NotFoundCard />;
    return <OutcomesReport program={searchParams.program} tracerHref="/outcomes/tracer" extra={<EvaluationSummary />} />;
}
