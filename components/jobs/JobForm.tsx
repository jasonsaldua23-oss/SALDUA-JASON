"use client";
import { useRef, useState } from "react";
import { useFormState } from "react-dom";
import { Plus, X } from "lucide-react";
import FormField, { inputClass } from "@/components/forms/FormField";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { SelectField, TextAreaField } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { saveJobAction } from "@/lib/actions/jobs";
import { CAREER_AREAS, JOB_TYPES, REGIONS, SKILL_LEVEL_OPTIONS, WORK_MODES } from "@/lib/constants";
import type { FormState } from "@/lib/forms";

type SkillOption = { id: number, name: string, category: string };
type SkillRow = { key: number, skillId: string, level: string, importance: "essential" | "preferred" };
type CredentialRow = { key: number, name: string, importance: "required" | "preferred" };

export type JobFormInitial = {
    title: string, orgName: string, description: string, careerArea: string, region: string, location: string,
    workMode: string, jobType: string, minYears: string, salary: string, closesOn: string,
    skills: { skillId: number, level: number, essential: boolean }[],
    credentials: { name: string, mandatory: boolean }[],
};

// starting rows are keyed by position, so the server and the browser render the same ids; added rows count up from here
const ADDED_ROW_KEYS = 1000;

const JobForm = ({ jobId, initial, catalogue, credentialSuggestions, orgLocked }: {
    jobId: number | null,
    initial: JobFormInitial,
    catalogue: SkillOption[],
    credentialSuggestions: string[],
    orgLocked: boolean,
}) => {
    const [state, formAction] = useFormState(saveJobAction.bind(null, jobId), {} as FormState);
    const e = state.errors ?? {};
    const v = (key: keyof JobFormInitial) => state.values?.[key] ?? String(initial[key] ?? "");
    const categories = Array.from(new Set(catalogue.map((skill) => skill.category)));

    const rowKey = useRef(ADDED_ROW_KEYS);
    const nextKey = () => ++rowKey.current;
    const [skills, setSkills] = useState<SkillRow[]>(() => initial.skills.length
        ? initial.skills.map((s, i) => ({ key: i, skillId: String(s.skillId), level: String(s.level), importance: s.essential ? "essential" : "preferred" }))
        : [{ key: 0, skillId: "", level: "2", importance: "essential" }]);
    const [credentials, setCredentials] = useState<CredentialRow[]>(() =>
        initial.credentials.map((c, i) => ({ key: i, name: c.name, importance: c.mandatory ? "required" : "preferred" })));

    const updateSkill = (key: number, change: Partial<SkillRow>) => setSkills(skills.map((row) => (row.key === key ? { ...row, ...change } : row)));
    const updateCredential = (key: number, change: Partial<CredentialRow>) => setCredentials(credentials.map((row) => (row.key === key ? { ...row, ...change } : row)));

    return (
        <form action={formAction} className="space-y-6" noValidate>
            <FormMessage message={state.message} ok={state.ok} />

            <fieldset className="space-y-4">
                <legend className="mb-1 text-lg font-semibold">The job</legend>
                <FormField id="title" label="Job title" defaultValue={v("title")} errors={e.title} placeholder="e.g. CNC Machine Operator" required />
                {orgLocked
                    ? <FormField id="orgName" label="Organization" value={initial.orgName} readOnly hint="Jobs are posted under your verified organization." />
                    : <FormField id="orgName" label="Organization" defaultValue={v("orgName")} errors={e.orgName} required />}
                <TextAreaField id="description" label="Description" rows={8} maxLength={5000} defaultValue={v("description")} errors={e.description}
                    hint="Duties, schedule, pay and benefits, and how to prepare. Applicants see this in full." />
                <div className="grid gap-4 sm:grid-cols-2">
                    <SelectField id="careerArea" label="Career area" options={CAREER_AREAS} defaultValue={v("careerArea")} errors={e.careerArea} />
                    <SelectField id="region" label="Region" options={REGIONS} defaultValue={v("region")} errors={e.region} />
                    <FormField id="location" label="Town or city (optional)" defaultValue={v("location")} errors={e.location} placeholder="e.g. Malolos, Bulacan" />
                    <FormField id="workMode" label="How the work is done" errors={e.workMode}>
                        <select id="workMode" name="workMode" defaultValue={v("workMode") || "onsite"} className={inputClass}>
                            {Object.entries(WORK_MODES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                    </FormField>
                    <FormField id="jobType" label="Type" errors={e.jobType}>
                        <select id="jobType" name="jobType" defaultValue={v("jobType") || "full_time"} className={inputClass}>
                            {Object.entries(JOB_TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                    </FormField>
                    <FormField id="minYears" label="Minimum years of experience" type="number" min={0} max={30} step={0.5} inputMode="decimal"
                        defaultValue={v("minYears") || "0"} errors={e.minYears} hint="Only work in this job's career area counts. 0 if none needed." />
                    <FormField id="salary" label="Pay (optional)" defaultValue={v("salary")} errors={e.salary} placeholder="e.g. ₱18,000–₱22,000 a month" />
                    <FormField id="closesOn" label="Closing date (optional)" type="date" defaultValue={v("closesOn")} errors={e.closesOn} />
                </div>
            </fieldset>

            <fieldset className="space-y-3">
                <legend className="text-lg font-semibold">Skills needed</legend>
                <p className="text-sm text-muted-foreground">Essential skills count double in applicants&apos; match scores. A lower level earns partial credit.</p>
                {e.skills && <p className="text-sm font-medium text-destructive" role="alert">{e.skills[0]}</p>}
                <ul className="space-y-2">
                    {skills.map((row, i) => (
                        <li key={row.key} className="grid gap-2 rounded-md border p-3 sm:grid-cols-[minmax(0,1fr)_9rem_9rem_auto] sm:items-end">
                            <div className="min-w-0 space-y-1">
                                <label htmlFor={`skill-${row.key}`} className="text-xs font-medium">Skill {i + 1}</label>
                                <select id={`skill-${row.key}`} name="skillId" value={row.skillId} onChange={(event) => updateSkill(row.key, { skillId: event.target.value })} className={inputClass}>
                                    <option value="">Choose…</option>
                                    {categories.map((category) => (
                                        <optgroup key={category} label={category}>
                                            {catalogue.filter((skill) => skill.category === category).map((skill) => <option key={skill.id} value={skill.id}>{skill.name}</option>)}
                                        </optgroup>
                                    ))}
                                </select>
                            </div>
                            <div className="space-y-1">
                                <label htmlFor={`level-${row.key}`} className="text-xs font-medium">Level</label>
                                <select id={`level-${row.key}`} name="skillLevel" value={row.level} onChange={(event) => updateSkill(row.key, { level: event.target.value })} className={inputClass}>
                                    {SKILL_LEVEL_OPTIONS.map((level) => <option key={level.value} value={level.value}>{level.label}</option>)}
                                </select>
                            </div>
                            <div className="space-y-1">
                                <label htmlFor={`importance-${row.key}`} className="text-xs font-medium">Importance</label>
                                <select id={`importance-${row.key}`} name="skillImportance" value={row.importance}
                                    onChange={(event) => updateSkill(row.key, { importance: event.target.value as SkillRow["importance"] })} className={inputClass}>
                                    <option value="essential">Essential</option>
                                    <option value="preferred">Preferred</option>
                                </select>
                            </div>
                            <Button type="button" variant="ghost" size="icon" onClick={() => setSkills(skills.filter((r) => r.key !== row.key))}
                                disabled={skills.length === 1} aria-label={`Remove skill ${i + 1}`}>
                                <X className="h-4 w-4" aria-hidden="true" />
                            </Button>
                        </li>
                    ))}
                </ul>
                <Button type="button" variant="outline" size="sm" disabled={skills.length >= 15}
                    onClick={() => setSkills([...skills, { key: nextKey(), skillId: "", level: "2", importance: "essential" }])}>
                    <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" /> Add a skill
                </Button>
            </fieldset>

            <fieldset className="space-y-3">
                <legend className="text-lg font-semibold">Certificates and licences</legend>
                <p className="text-sm text-muted-foreground">Optional. Applicants missing a required one see a warning, and the job ranks lower for them.</p>
                {e.credentials && <p className="text-sm font-medium text-destructive" role="alert">{e.credentials[0]}</p>}
                <datalist id="job-credential-suggestions">{credentialSuggestions.map((name) => <option key={name} value={name} />)}</datalist>
                <ul className="space-y-2">
                    {credentials.map((row, i) => (
                        <li key={row.key} className="grid gap-2 rounded-md border p-3 sm:grid-cols-[minmax(0,1fr)_9rem_auto] sm:items-end">
                            <div className="min-w-0 space-y-1">
                                <label htmlFor={`credential-${row.key}`} className="text-xs font-medium">Credential {i + 1}</label>
                                <input id={`credential-${row.key}`} name="credentialName" list="job-credential-suggestions" value={row.name} autoComplete="off"
                                    onChange={(event) => updateCredential(row.key, { name: event.target.value })} className={inputClass} />
                            </div>
                            <div className="space-y-1">
                                <label htmlFor={`credential-importance-${row.key}`} className="text-xs font-medium">Importance</label>
                                <select id={`credential-importance-${row.key}`} name="credentialImportance" value={row.importance}
                                    onChange={(event) => updateCredential(row.key, { importance: event.target.value as CredentialRow["importance"] })} className={inputClass}>
                                    <option value="required">Required</option>
                                    <option value="preferred">Preferred</option>
                                </select>
                            </div>
                            <Button type="button" variant="ghost" size="icon" onClick={() => setCredentials(credentials.filter((r) => r.key !== row.key))}
                                aria-label={`Remove credential ${i + 1}`}>
                                <X className="h-4 w-4" aria-hidden="true" />
                            </Button>
                        </li>
                    ))}
                </ul>
                <Button type="button" variant="outline" size="sm" disabled={credentials.length >= 8}
                    onClick={() => setCredentials([...credentials, { key: nextKey(), name: "", importance: "preferred" }])}>
                    <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" /> Add a certificate or licence
                </Button>
            </fieldset>

            <div className="flex justify-end border-t pt-4">
                <SubmitButton pendingText="Saving…">{jobId ? "Save changes" : "Post job"}</SubmitButton>
            </div>
        </form>
    );
}

export default JobForm;
