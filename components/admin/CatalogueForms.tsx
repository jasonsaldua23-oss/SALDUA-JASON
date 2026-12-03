"use client";
import { useRef, useState } from "react";
import FormField, { inputClass } from "@/components/forms/FormField";
import { cn } from "@/lib/utils";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { useSaveForm } from "@/components/forms/useSaveForm";
import { addSkillAction, reviewCredentialAction, saveMatchWeightsAction, saveResourceAction } from "@/lib/actions/admin";
import { CAREER_AREAS } from "@/lib/constants";

export const AddSkillForm = () => {
    const form = useRef<HTMLFormElement>(null);
    const [state, formAction] = useSaveForm(addSkillAction, () => form.current?.reset());
    const e = state.errors ?? {};
    return (
        <form ref={form} action={formAction} className="flex flex-wrap items-start gap-2" noValidate>
            <FormField id="skill-name" name="name" label="New skill" defaultValue={state.values?.name} errors={e.name} maxLength={80} className="min-w-[12rem] flex-1" />
            <FormField id="skill-category" label="Category" errors={e.category}>
                <select id="skill-category" name="category" defaultValue={state.values?.category ?? ""} className={inputClass}>
                    <option value="" disabled>Choose…</option>
                    {[...CAREER_AREAS, "Workplace skills"].map((category) => <option key={category}>{category}</option>)}
                </select>
            </FormField>
            <SubmitButton className="mt-7" pendingText="Adding…">Add skill</SubmitButton>
        </form>
    );
}

export const CredentialReviewForm = ({ id, name }: { id: number, name: string }) => {
    const [state, formAction] = useSaveForm(reviewCredentialAction.bind(null, id));
    const error = state.errors?.name?.[0];
    return (
        <form action={formAction} className="flex flex-wrap items-start gap-2" noValidate>
            <label htmlFor={`credential-${id}`} className="sr-only">Name for {name}</label>
            <div className="min-w-[14rem] flex-1">
                <input id={`credential-${id}`} name="name" defaultValue={name} maxLength={150} className={cn(inputClass, "h-8 text-xs")}
                    aria-invalid={error ? true : undefined} aria-describedby={error ? `credential-${id}-error` : undefined} />
                {error && <p id={`credential-${id}-error`} className="mt-1 text-xs font-medium text-destructive">{error}</p>}
            </div>
            <SubmitButton size="sm" variant="outline" className="h-8" pendingText="…" aria-label={`Approve ${name}`}>Approve</SubmitButton>
        </form>
    );
}

type Option = { id: number, name: string };
export type ResourceFormInitial = { kind: string, targetId: string, title: string, provider: string, format: string, cost: string, url: string, hours: string, reviewed: boolean };

export const ResourceForm = ({ id, initial, skills, credentials }: { id: number | null, initial: ResourceFormInitial, skills: Option[], credentials: Option[] }) => {
    const form = useRef<HTMLFormElement>(null);
    const [kind, setKind] = useState(initial.kind);
    const [targetId, setTargetId] = useState(initial.targetId);
    const [state, formAction] = useSaveForm(saveResourceAction.bind(null, id), () => {
        if (!id) {
            form.current?.reset();
            setKind(initial.kind);
            setTargetId(initial.targetId);
        }
    });
    const e = state.errors ?? {};
    const v = (key: Exclude<keyof ResourceFormInitial, "reviewed">) => state.values?.[key] ?? initial[key];
    const prefix = id ? `resource-${id}` : "resource-new";
    const options = kind === "skill" ? skills : kind === "credential" ? credentials : [];
    return (
        <form ref={form} action={formAction} className="space-y-3" noValidate>
            {!state.ok && <FormMessage message={state.message} />}
            <div className="grid gap-3 sm:grid-cols-2">
                <FormField id={`${prefix}-kind`} label="Helps with" errors={e.kind}>
                    <select id={`${prefix}-kind`} name="kind" value={kind} onChange={(event) => { setKind(event.target.value); setTargetId(""); }} className={inputClass}>
                        <option value="skill">A skill</option>
                        <option value="credential">A certificate or licence</option>
                        <option value="experience">Experience</option>
                    </select>
                </FormField>
                <FormField id={`${prefix}-target`} label="Which skill or credential" errors={e.targetId} hint="Leave as is for experience.">
                    <select id={`${prefix}-target`} name="targetId" value={kind === "experience" ? "" : targetId} onChange={(event) => setTargetId(event.target.value)}
                        disabled={kind === "experience"} className={inputClass}>
                        <option value="">{kind === "experience" ? "Not needed for experience" : "Choose…"}</option>
                        {options.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                    </select>
                </FormField>
                <FormField id={`${prefix}-title`} name="title" label="Title" defaultValue={v("title")} errors={e.title} maxLength={150} />
                <FormField id={`${prefix}-provider`} name="provider" label="Provider (optional)" defaultValue={v("provider")} errors={e.provider} maxLength={100} placeholder="e.g. TESDA, a university extension office" />
                <FormField id={`${prefix}-format`} name="format" label="Format (optional)" defaultValue={v("format")} errors={e.format} maxLength={60} placeholder="e.g. Self-paced online" />
                <FormField id={`${prefix}-cost`} name="cost" label="Cost (optional)" defaultValue={v("cost")} errors={e.cost} maxLength={60} placeholder="e.g. Free, About ₱1,500" />
                <FormField id={`${prefix}-hours`} name="hours" label="Hours (optional)" type="number" min={1} max={1000} defaultValue={v("hours")} errors={e.hours} />
                <FormField id={`${prefix}-url`} name="url" label="Link (optional)" type="url" defaultValue={v("url")} errors={e.url} placeholder="https://" />
            </div>
            <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="reviewed" defaultChecked={initial.reviewed} className="h-4 w-4 accent-[hsl(var(--primary))]" />
                Reviewed: provider and cost checked, so it can be suggested to alumni
            </label>
            <SubmitButton size="sm" pendingText="Saving…">{id ? "Save resource" : "Add resource"}</SubmitButton>
        </form>
    );
}

export const MatchWeightsForm = ({ weights }: { weights: { skills: number, cred: number, exp: number, pref: number } }) => {
    const [state, formAction] = useSaveForm(saveMatchWeightsAction);
    const fields = [["skills", "Skills"], ["cred", "Certificates and licences"], ["exp", "Experience"], ["pref", "Preferences (area and location)"]] as const;
    return (
        <form action={formAction} className="space-y-4" noValidate>
            {!state.ok && <FormMessage message={state.message} />}
            <div className="grid gap-3 sm:grid-cols-2">
                {fields.map(([key, label]) => (
                    <FormField key={key} id={`weight-${key}`} name={key} label={label} type="number" min={0} max={100} inputMode="numeric"
                        defaultValue={state.values?.[key] ?? String(weights[key])} errors={key === "skills" ? undefined : state.errors?.[key]} />
                ))}
            </div>
            <p className="text-xs text-muted-foreground">They must add up to 100. A part a job does not ask for is left out and the rest are scaled up.</p>
            <SubmitButton pendingText="Saving…">Save weights</SubmitButton>
        </form>
    );
}
