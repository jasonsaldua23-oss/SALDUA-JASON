import type { Metadata } from "next";
import Link from "next/link";
import { AddSkillForm, CredentialReviewForm, ResourceForm } from "@/components/admin/CatalogueForms";
import ActionButton from "@/components/forms/ActionButton";
import { Badge } from "@/components/ui/badge";
import { deleteResourceAction, setCredentialActiveAction, setSkillActiveAction } from "@/lib/actions/admin";
import { requireAdmin } from "@/lib/auth/guards";
import { listCredentialsForAdmin, listSkillsForAdmin } from "@/models/admin.model";
import { listResources } from "@/models/plan.model";

export const metadata: Metadata = { title: "Catalogue" };

const TABS = { skills: "Skills", credentials: "Certificates and licences", resources: "Learning resources" } as const;
type Tab = keyof typeof TABS;

export default async function AdminCataloguePage({ searchParams }: { searchParams: { tab?: string } }) {
    await requireAdmin();
    const tab: Tab = searchParams.tab && searchParams.tab in TABS ? searchParams.tab as Tab : "skills";
    const [skills, credentials] = await Promise.all([listSkillsForAdmin(), listCredentialsForAdmin()]);

    return (
        <section aria-labelledby="catalogue-heading" className="rounded-2xl border bg-card">
            <div className="space-y-3 border-b p-4">
                <h1 id="catalogue-heading" className="text-lg font-semibold">Catalogue</h1>
                <nav aria-label="Catalogue sections" className="flex flex-wrap gap-2 text-sm">
                    {(Object.keys(TABS) as Tab[]).map((target) => (
                        <Link key={target} href={`/admin/catalogue?tab=${target}`} aria-current={tab === target ? "page" : undefined}
                            className="rounded-lg border px-3 py-1 font-medium hover:bg-muted aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground">
                            {TABS[target]}
                        </Link>
                    ))}
                </nav>
            </div>

            {tab === "skills" && (
                <div className="space-y-4 p-4">
                    <AddSkillForm />
                    <p className="text-xs text-muted-foreground">Retired skills stay on the profiles and jobs that already list them, but cannot be chosen again.</p>
                    <ul className="divide-y rounded-md border">
                        {skills.map((skill) => (
                            <li key={skill.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                                <span className={skill.active ? "" : "text-muted-foreground line-through"}>
                                    <span className="font-medium">{skill.name}</span>
                                    <span className="text-xs text-muted-foreground"> · {skill.category} · {skill.people} people · {skill.jobs} jobs</span>
                                </span>
                                <ActionButton action={setSkillActiveAction.bind(null, skill.id, !skill.active)} size="sm" variant="ghost" aria-label={`${skill.active ? "Retire" : "Restore"} ${skill.name}`}>
                                    {skill.active ? "Retire" : "Restore"}
                                </ActionButton>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {tab === "credentials" && (
                <div className="space-y-4 p-4">
                    <p className="text-sm text-muted-foreground">
                        Names members typed are matched ignoring case and punctuation. Approve one (fixing its name if needed) to suggest it to everyone.
                    </p>
                    <ul className="divide-y rounded-md border">
                        {credentials.map((credential) => (
                            <li key={credential.id} className="space-y-2 px-3 py-2 text-sm">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className={credential.active ? "" : "text-muted-foreground line-through"}>
                                        <span className="font-medium">{credential.name}</span>
                                        <span className="text-xs text-muted-foreground"> · {credential.holders} holders · {credential.jobs} jobs</span>
                                        {!credential.reviewed && <Badge variant="secondary" className="ml-2 font-normal">Typed by a member</Badge>}
                                    </span>
                                    <ActionButton action={setCredentialActiveAction.bind(null, credential.id, !credential.active)} size="sm" variant="ghost"
                                        aria-label={`${credential.active ? "Retire" : "Restore"} ${credential.name}`}>
                                        {credential.active ? "Retire" : "Restore"}
                                    </ActionButton>
                                </div>
                                {!credential.reviewed && <CredentialReviewForm id={credential.id} name={credential.name} />}
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {tab === "resources" && <Resources skills={skills.filter((s) => s.active)} credentials={credentials.filter((c) => c.active)} />}
        </section>
    );
}

const Resources = async ({ skills, credentials }: { skills: { id: number, name: string }[], credentials: { id: number, name: string }[] }) => {
    const resources = await listResources();
    return (
        <div className="space-y-4 p-4">
            <p className="text-sm text-muted-foreground">Only reviewed resources are suggested in skill gaps and development plans. Skillbridge never invents courses.</p>
            <details className="rounded-md border p-3">
                <summary className="cursor-pointer text-sm font-semibold">Add a resource</summary>
                <div className="mt-3">
                    <ResourceForm id={null} skills={skills} credentials={credentials}
                        initial={{ kind: "skill", targetId: "", title: "", provider: "", format: "", cost: "", url: "", hours: "", reviewed: false }} />
                </div>
            </details>
            <ul className="divide-y rounded-md border">
                {resources.map((resource) => (
                    <li key={resource.id} className="space-y-2 px-3 py-3 text-sm">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                                <p className="font-medium">{resource.title}</p>
                                <p className="text-xs text-muted-foreground">
                                    For {resource.kind === "experience" ? "experience" : resource.target}
                                    {[resource.provider, resource.format, resource.cost, resource.hours ? `${resource.hours} h` : ""].filter(Boolean).map((fact) => ` · ${fact}`)}
                                </p>
                            </div>
                            <div className="flex items-center gap-2">
                                <Badge variant={resource.reviewed ? "default" : "outline"} className="font-normal">{resource.reviewed ? "Reviewed" : "Not reviewed"}</Badge>
                                <ActionButton action={deleteResourceAction.bind(null, resource.id)} size="sm" variant="ghost" className="text-destructive" aria-label={`Remove ${resource.title}`}>Remove</ActionButton>
                            </div>
                        </div>
                        <details>
                            <summary className="cursor-pointer text-xs font-medium text-primary">Edit</summary>
                            <div className="mt-3">
                                <ResourceForm id={resource.id} skills={skills} credentials={credentials} initial={{
                                    kind: resource.kind, targetId: String(resource.skillId ?? resource.credentialId ?? ""), title: resource.title, provider: resource.provider,
                                    format: resource.format, cost: resource.cost, url: resource.url, hours: resource.hours ? String(resource.hours) : "", reviewed: resource.reviewed,
                                }} />
                            </div>
                        </details>
                    </li>
                ))}
            </ul>
        </div>
    );
}
