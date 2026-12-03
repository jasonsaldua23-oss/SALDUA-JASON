import type { Metadata } from "next";
import TracerResults from "@/components/reports/TracerResults";

export const metadata: Metadata = { title: "Tracer results" };

// the same results faculty see at /outcomes/tracer
export default function TracerResultsPage({ searchParams }: { searchParams: { batch?: string, spec?: string } }) {
    return <TracerResults searchParams={searchParams} />;
}
