import type { Metadata } from "next";
import OutcomesReport from "@/components/reports/OutcomesReport";
import EvaluationSummary from "@/components/reports/EvaluationSummary";
import { requireAdmin } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Graduate outcomes" };

// the same report faculty read at /outcomes
export default async function AdminOutcomesPage({ searchParams }: { searchParams: { program?: string } }) {
    await requireAdmin();
    return <OutcomesReport program={searchParams.program} tracerHref="/admin/tracer" extra={<EvaluationSummary />} />;
}
