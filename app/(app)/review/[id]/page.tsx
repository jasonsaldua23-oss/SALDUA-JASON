import type { Metadata } from "next";
import Link from "next/link";
import NotFoundCard from "@/components/layout/NotFoundCard";
import { ArrowLeft } from "lucide-react";
import RatingForm from "@/components/evaluation/RatingForm";
import { parsePositiveInt } from "@/lib/forms";
import { getViewer } from "@/lib/viewer";
import { getCaseForReview, listReviewerRatings } from "@/models/evaluation.model";

export const metadata: Metadata = { title: "Rate a case" };

const Row = ({ label, children }: { label: string, children: React.ReactNode }) => (
    <div className="grid gap-1 py-2 sm:grid-cols-[10rem_minmax(0,1fr)]">
        <dt className="text-muted-foreground">{label}</dt>
        <dd>{children}</dd>
    </div>
);

const list = (items: string[], none: string) => (items.length ? items.join(", ") : <span className="text-muted-foreground">{none}</span>);

// one blinded case: the anonymous profile and the pooled jobs, with no name and no method labels
export default async function ReviewCasePage({ params }: { params: { id: string } }) {
    const viewer = await getViewer();
    if (viewer.role !== "reviewer") return <NotFoundCard />;
    const id = parsePositiveInt(params.id);
    const found = id ? await getCaseForReview(id) : undefined;
    if (!found) return <NotFoundCard />;
    const { profile } = found;
    const saved = Object.fromEntries(await listReviewerRatings(found.id, viewer.id));

    return (
        <div className="mx-auto max-w-3xl space-y-4">
            <Link href="/review" className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-2 hover:underline">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />All cases
            </Link>
            <section aria-labelledby="profile-heading" className="rounded-2xl border bg-card p-5">
                <h1 id="profile-heading" className="page-title">Case {found.id}</h1>
                <p className="text-sm text-muted-foreground">An anonymous graduate profile, as it was when the case was made.</p>
                <dl className="mt-3 divide-y text-sm">
                    <Row label="Degree program">{profile.program ?? "Not given"}{profile.gradYear && `, batch ${profile.gradYear}`}</Row>
                    <Row label="Employment">{profile.employmentStatus ?? "Not given"}</Row>
                    <Row label="Experience">{profile.experience.length ? profile.experience.join("; ") : profile.noExperience ? "No work experience yet" : <span className="text-muted-foreground">Not filled in</span>}</Row>
                    <Row label="Skills">{list(profile.skills, "None listed")}</Row>
                    <Row label="Certificates and licences">{list(profile.credentials, "None listed")}</Row>
                    <Row label="Career interests">{list(profile.interests, "None chosen")}</Row>
                    <Row label="Preferred places">{list(profile.regions, "None chosen")}</Row>
                </dl>
            </section>
            <section aria-labelledby="jobs-heading" className="space-y-3">
                <h2 id="jobs-heading" className="px-1 text-lg font-semibold">Jobs to rate ({found.pool.length})</h2>
                <RatingForm caseId={found.id} pool={found.pool} saved={saved} />
            </section>
        </div>
    );
}
