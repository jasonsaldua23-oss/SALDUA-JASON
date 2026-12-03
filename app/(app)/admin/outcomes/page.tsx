import type { Metadata } from "next";
import OutcomesReport from "@/components/reports/OutcomesReport";
import EvaluationSummary from "@/components/reports/EvaluationSummary";

export const metadata: Metadata = { title: "Graduate outcomes" };

// the same report faculty read at /outcomes
export default function AdminOutcomesPage({ searchParams }: { searchParams: { program?: string } }) {
    return <OutcomesReport program={searchParams.program} tracerHref="/admin/tracer" extra={<EvaluationSummary />} />;
}
