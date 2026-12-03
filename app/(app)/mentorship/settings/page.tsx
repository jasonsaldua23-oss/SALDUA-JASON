import type { Metadata } from "next";
import Link from "next/link";
import NotFoundCard from "@/components/layout/NotFoundCard";
import { ArrowLeft } from "lucide-react";
import MentorSettingsForm from "@/components/mentorship/MentorSettingsForm";
import { getViewer } from "@/lib/viewer";
import { getMentorSettings } from "@/models/mentorship.model";

export const metadata: Metadata = { title: "Mentor settings" };

export default async function MentorSettingsPage() {
    const viewer = await getViewer();
    if (viewer.role !== "alumni") return <NotFoundCard />;
    const settings = (await getMentorSettings(viewer.id)) ?? { accepting: true, maxMentees: 2, availability: "", about: "", topics: [] };

    return (
        <div className="mx-auto max-w-2xl space-y-3">
            <Link href="/mentorship" className="inline-flex items-center gap-1 px-4 text-sm font-medium text-primary underline-offset-2 hover:underline sm:px-0">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />Mentorship
            </Link>
            <section aria-labelledby="settings-heading" className="rounded-2xl border bg-card p-5 sm:p-6">
                <h1 id="settings-heading" className="page-title">Mentor settings</h1>
                <p className="mb-5 mt-1 text-sm text-muted-foreground">Share what you have learned since graduating. Mentoring takes as little as one chat a month.</p>
                <MentorSettingsForm settings={settings} />
            </section>
        </div>
    );
}
