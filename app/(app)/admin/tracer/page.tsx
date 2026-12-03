import type { Metadata } from "next";
import TracerResults from "@/components/reports/TracerResults";
import { requireAdmin } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Tracer results" };

// the same results faculty see at /outcomes/tracer
export default async function TracerResultsPage({ searchParams }: { searchParams: { batch?: string, spec?: string } }) {
    await requireAdmin();
    return <TracerResults searchParams={searchParams} />;
}
