import type { Metadata } from "next";
import NotFoundCard from "@/components/layout/NotFoundCard";
import TracerResults from "@/components/reports/TracerResults";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Tracer results" };

export default async function FacultyTracerPage({ searchParams }: { searchParams: { batch?: string, spec?: string } }) {
    if ((await getViewer()).role !== "faculty") return <NotFoundCard />;
    return <TracerResults searchParams={searchParams} />;
}
