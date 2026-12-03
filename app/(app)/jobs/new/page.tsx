import type { Metadata } from "next";
import NotFoundCard from "@/components/layout/NotFoundCard";
import { Lock } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import JobForm from "@/components/jobs/JobForm";
import { Card } from "@/components/ui/card";
import { getViewer } from "@/lib/viewer";
import { listCredentialSuggestions } from "@/models/certification.model";
import { getEmployerDetails } from "@/models/profile.model";
import { listCatalogueSkills } from "@/models/skill.model";

export const metadata: Metadata = { title: "Post a job" };

// employers only (the app layout answers "not found" to everyone else)
export default async function NewJobPage() {
    const viewer = await getViewer();
    // also checked here: moving between pages inside the app does not re-run the shared layout
    if (viewer.role !== "employer") return <NotFoundCard />;
    if (viewer.status !== "active") {
        return (
            <Card className="mx-auto max-w-2xl">
                <EmptyState icon={Lock} title="Posting opens after verification">You can post jobs once career services verifies your organization.</EmptyState>
            </Card>
        );
    }

    const [catalogue, credentialSuggestions, employer] = await Promise.all([
        listCatalogueSkills(),
        listCredentialSuggestions(),
        getEmployerDetails(viewer.id),
    ]);

    return (
        <div className="mx-auto max-w-3xl rounded-2xl border bg-card p-5 sm:p-6">
            <h1 className="mb-1 page-title">Post a job</h1>
            <p className="mb-6 text-sm text-muted-foreground">Alumni see how they match each requirement. Verified alumni who match well are told about the job.</p>
            <JobForm jobId={null} orgLocked catalogue={catalogue} credentialSuggestions={credentialSuggestions}
                initial={{ title: "", orgName: employer?.orgName ?? "", description: "", careerArea: "", region: "", location: "",
                    workMode: "onsite", jobType: "full_time", minYears: "0", salary: "", closesOn: "", skills: [], credentials: [] }} />
        </div>
    );
}
