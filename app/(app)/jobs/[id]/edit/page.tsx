import type { Metadata } from "next";
import NotFoundCard from "@/components/layout/NotFoundCard";
import JobForm from "@/components/jobs/JobForm";
import { parsePositiveInt } from "@/lib/forms";
import { getViewer } from "@/lib/viewer";
import { listCredentialSuggestions } from "@/models/certification.model";
import { getJob } from "@/models/job.model";
import { listCatalogueSkills } from "@/models/skill.model";

export const metadata: Metadata = { title: "Edit job" };

export default async function EditJobPage({ params }: { params: { id: string } }) {
    const viewer = await getViewer();
    const id = parsePositiveInt(params.id);
    const job = id ? await getJob(id) : undefined;
    // only the employer who posted it
    if (!job || job.posterId !== viewer.id || viewer.role !== "employer") return <NotFoundCard />;

    const [catalogue, credentialSuggestions] = await Promise.all([listCatalogueSkills(), listCredentialSuggestions()]);

    return (
        <div className="mx-auto max-w-3xl rounded-2xl border bg-card p-5 sm:p-6">
            <h1 className="mb-6 page-title">Edit job</h1>
            <JobForm jobId={job.id} orgLocked catalogue={catalogue} credentialSuggestions={credentialSuggestions}
                initial={{
                    title: job.title, orgName: job.orgName, description: job.description, careerArea: job.careerArea, region: job.region,
                    location: job.location, workMode: job.workMode, jobType: job.jobType, minYears: String(job.minYears), salary: job.salary,
                    closesOn: job.closesOn ?? "",
                    skills: job.skills.map((skill) => ({ skillId: skill.skillId, level: skill.level, essential: skill.essential })),
                    credentials: job.credentials.map((credential) => ({ name: credential.name, mandatory: credential.mandatory })),
                }} />
        </div>
    );
}
