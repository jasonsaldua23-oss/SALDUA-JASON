"use client";
// Add / edit / remove entries: experience, education, projects, certifications
import { useState } from "react";
import FormField from "@/components/forms/FormField";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { SelectField, TextAreaField } from "@/components/forms/fields";
import { useSaveForm } from "@/components/forms/useSaveForm";
import {
    deleteCertificationAction, deleteEducationAction, deleteExperienceAction, deleteProjectAction, saveCertificationAction,
    saveEducationAction, saveExperienceAction, saveProjectAction, setNoneYetAction,
} from "@/lib/actions/profile";
import { EMPLOYMENT_TYPES, WORK_AREAS } from "@/lib/constants";
import type { FormState } from "@/lib/forms";
import type { ICertification } from "@/models/certification.model";
import type { IEducation } from "@/models/education.model";
import type { IExperience } from "@/models/experience.model";
import type { IProject } from "@/models/project.model";
import DeleteButton from "./DeleteButton";
import EditDialog from "./EditDialog";
import FormButtons from "./FormButtons";

// the shape every entry form shares: fields, then Cancel/Save, then (when editing) Remove
const EntryForm = ({ action, close, id, remove, children }: {
    action: (state: FormState, formData: FormData) => Promise<FormState>,
    close: () => void,
    id?: number,
    remove?: { action: (state: FormState) => Promise<FormState>, label: string },
    children: (state: FormState) => React.ReactNode,
}) => {
    const [state, formAction] = useSaveForm(action, close);
    return (
        <div className="space-y-4">
            <form action={formAction} className="space-y-4" noValidate>
                <FormMessage message={state.ok ? undefined : state.message} />
                {id !== undefined && <input type="hidden" name="id" value={id} />}
                {children(state)}
                <FormButtons close={close} />
            </form>
            {remove && <div className="border-t pt-3"><DeleteButton action={remove.action} label={remove.label} onDeleted={close} /></div>}
        </div>
    );
}

const valueOf = <T,>(state: FormState, item: T | undefined, key: keyof T & string) =>
    state.values?.[key] ?? (item?.[key] == null ? "" : String(item[key]));

// ---------- experience ----------

const ExperienceFields = ({ state, item }: { state: FormState, item?: IExperience }) => {
    const e = state.errors ?? {};
    const v = (key: keyof IExperience & string) => valueOf(state, item, key);
    const [current, setCurrent] = useState(state.values ? state.values.current === "on" : !!item && item.endMonth === null);

    return (
        <>
            <FormField id="title" label="Title" defaultValue={v("title")} errors={e.title} placeholder="e.g. Production Technician" required />
            <div className="grid gap-4 sm:grid-cols-2">
                <SelectField id="employmentType" label="Type of work" options={EMPLOYMENT_TYPES} defaultValue={v("employmentType")} errors={e.employmentType} />
                <FormField id="company" label="Company or organization" defaultValue={v("company")} errors={e.company} required />
            </div>
            <SelectField id="careerArea" label="Career area" options={WORK_AREAS} defaultValue={v("careerArea")} errors={e.careerArea}
                hint="Only work in a job's own career area counts toward that job's experience requirement." />
            <FormField id="location" label="Location (optional)" defaultValue={v("location")} errors={e.location} placeholder="e.g. Malolos, Bulacan" />
            <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="current" checked={current} onChange={(event) => setCurrent(event.target.checked)}
                    className="h-4 w-4 accent-[hsl(var(--primary))]" />
                I currently work here
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="startMonth" label="Start" type="month" defaultValue={v("startMonth")} errors={e.startMonth} required />
                {!current && <FormField id="endMonth" label="End" type="month" defaultValue={v("endMonth")} errors={e.endMonth} />}
            </div>
            <TextAreaField id="description" label="Description (optional)" rows={4} maxLength={2000} defaultValue={v("description")} errors={e.description}
                hint="What you did and the tools or machines you used." />
        </>
    );
}

export const ExperienceEditor = ({ item }: { item?: IExperience }) => (
    <EditDialog title={item ? "Edit experience" : "Add experience"} triggerLabel={item ? `Edit ${item.title} at ${item.company}` : "Add experience"} trigger={item ? "edit" : "add"}>
        {(close) => (
            <EntryForm action={saveExperienceAction} close={close} id={item?.id}
                remove={item && { action: deleteExperienceAction.bind(null, item.id), label: "Remove this experience" }}>
                {(state) => <ExperienceFields state={state} item={item} />}
            </EntryForm>
        )}
    </EditDialog>
);

// ---------- education ----------

export const EducationEditor = ({ item }: { item?: IEducation }) => (
    <EditDialog title={item ? "Edit education" : "Add education"} triggerLabel={item ? `Edit ${item.degree} at ${item.school}` : "Add education"} trigger={item ? "edit" : "add"}>
        {(close) => (
            <EntryForm action={saveEducationAction} close={close} id={item?.id}
                remove={item && { action: deleteEducationAction.bind(null, item.id), label: "Remove this education" }}>
                {(state) => {
                    const e = state.errors ?? {};
                    const v = (key: keyof IEducation & string) => valueOf(state, item, key);
                    return (
                        <>
                            <FormField id="school" label="School" defaultValue={v("school")} errors={e.school} required />
                            <FormField id="degree" label="Degree or course" defaultValue={v("degree")} errors={e.degree} placeholder="e.g. master's degree, short course, TESDA NC II" required />
                            <FormField id="field" label="Field of study (optional)" defaultValue={v("field")} errors={e.field} />
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField id="startYear" label="Start year (optional)" inputMode="numeric" defaultValue={v("startYear")} errors={e.startYear} />
                                <FormField id="endYear" label="End year (or expected)" inputMode="numeric" defaultValue={v("endYear")} errors={e.endYear} />
                            </div>
                            <TextAreaField id="description" label="Description (optional)" rows={3} maxLength={1000} defaultValue={v("description")} errors={e.description} />
                        </>
                    );
                }}
            </EntryForm>
        )}
    </EditDialog>
);

// ---------- projects ----------

export const ProjectEditor = ({ item }: { item?: IProject }) => (
    <EditDialog title={item ? "Edit project" : "Add project"} triggerLabel={item ? `Edit project ${item.title}` : "Add project"} trigger={item ? "edit" : "add"}>
        {(close) => (
            <EntryForm action={saveProjectAction} close={close} id={item?.id}
                remove={item && { action: deleteProjectAction.bind(null, item.id), label: "Remove this project" }}>
                {(state) => {
                    const e = state.errors ?? {};
                    const v = (key: keyof IProject & string) => valueOf(state, item, key);
                    return (
                        <>
                            <FormField id="title" label="Project name" defaultValue={v("title")} errors={e.title} placeholder="e.g. Capstone: automated sorting conveyor" required />
                            <TextAreaField id="description" label="Description (optional)" rows={4} maxLength={1000} defaultValue={v("description")} errors={e.description}
                                hint="The problem, what you built and your part in it." />
                            <FormField id="url" label="Link (optional)" type="url" placeholder="https://" defaultValue={v("url")} errors={e.url} />
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField id="startMonth" label="Start (optional)" type="month" defaultValue={v("startMonth")} errors={e.startMonth} />
                                <FormField id="endMonth" label="End (optional)" type="month" defaultValue={v("endMonth")} errors={e.endMonth} />
                            </div>
                        </>
                    );
                }}
            </EntryForm>
        )}
    </EditDialog>
);

// ---------- certifications ----------

export const CertificationEditor = ({ item, suggestions }: { item?: ICertification, suggestions: string[] }) => (
    <EditDialog title={item ? "Edit certificate or licence" : "Add certificate or licence"} triggerLabel={item ? `Edit ${item.name}` : "Add certificate or licence"} trigger={item ? "edit" : "add"}>
        {(close) => (
            <EntryForm action={saveCertificationAction} close={close} id={item?.id}
                remove={item && { action: deleteCertificationAction.bind(null, item.id), label: "Remove this certificate" }}>
                {(state) => {
                    const e = state.errors ?? {};
                    const v = (key: keyof ICertification & string) => valueOf(state, item, key);
                    return (
                        <>
                            <FormField id="name" label="Name" defaultValue={v("name")} errors={e.name} list="credential-suggestions" autoComplete="off" required
                                hint="Type it as it appears on the certificate, e.g. “PRC Registered Nurse licence” or “TESDA NC II, Bookkeeping”." />
                            <datalist id="credential-suggestions">
                                {suggestions.map((name) => <option key={name} value={name} />)}
                            </datalist>
                            <FormField id="issuer" label="Issued by (optional)" defaultValue={v("issuer")} errors={e.issuer} placeholder="e.g. PRC, TESDA, Civil Service Commission" />
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField id="issuedMonth" label="Issued (optional)" type="month" defaultValue={v("issuedMonth")} errors={e.issuedMonth} />
                                <FormField id="expiresMonth" label="Expires (optional)" type="month" defaultValue={v("expiresMonth")} errors={e.expiresMonth} />
                            </div>
                            <FormField id="credentialRef" label="Certificate or licence number (optional)" defaultValue={v("credentialRef")} errors={e.credentialRef} />
                            <FormField id="url" label="Link to verify it (optional)" type="url" placeholder="https://" defaultValue={v("url")} errors={e.url} />
                        </>
                    );
                }}
            </EntryForm>
        )}
    </EditDialog>
);

// ---------- "I have none yet" ----------

// lets matching tell "none" (not met) apart from "not filled in" (unknown)
export const NoneYetButton = ({ section, none }: { section: "experience" | "certifications", none: boolean }) => {
    const [, formAction] = useSaveForm(setNoneYetAction.bind(null, section, !none));
    const label = section === "experience" ? "I don't have work experience yet" : "I don't have certificates yet";
    return (
        <form action={formAction}>
            <SubmitButton variant="outline" size="sm" pendingText="Saving…">
                {none ? "Undo" : label}
            </SubmitButton>
        </form>
    );
}
