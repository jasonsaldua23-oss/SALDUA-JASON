"use client";
import { useFormState } from "react-dom";
import FormField, { describedByFor, inputClass } from "@/components/forms/FormField";
import { cn } from "@/lib/utils";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { submitDetailsAction } from "@/lib/actions/onboarding";
import { REGIONS } from "@/lib/constants";
import type { FormState } from "@/lib/forms";
import type { IEmployerDetails } from "@/models/profile.model";

// employers' details; graduates use GraduateDetailsForm. Invited employers are verified as soon as they send them.
type Props = { role: "employer", saved?: Partial<IEmployerDetails>, invited?: boolean };

const OnboardingForm = (props: Props) => {
    const [state, formAction] = useFormState(submitDetailsAction, {} as FormState);
    const e = state.errors ?? {};
    // after an error show what was typed; otherwise what was sent before (when correcting details)
    const value = (key: string) => state.values?.[key] ?? (props.saved as Record<string, unknown> | undefined)?.[key]?.toString() ?? "";

    return (
        <form action={formAction} className="rounded-2xl border bg-card shadow-[0_1px_2px_rgba(20,32,27,0.04)]" noValidate>
            <div className="space-y-5 p-5 sm:p-8">
                <div>
                    <h2 className="text-xl font-semibold tracking-tight">Your organization</h2>
                    <p className="mt-1 text-sm text-muted-foreground">Graduates see this on your jobs and your organization page.</p>
                </div>
                <FormMessage message={state.message} ok={state.ok} />
                <FormField id="orgName" label="Organization name" autoComplete="organization" defaultValue={value("orgName")} errors={e.orgName} required />
                <div className="grid gap-5 sm:grid-cols-2">
                    <FormField id="industry" label="Industry" placeholder="e.g. Manufacturing" defaultValue={value("industry")} errors={e.industry} required />
                    <FormField id="region" label="Location" errors={e.region}>
                        <select id="region" name="region" defaultValue={value("region")} className={inputClass}
                            aria-invalid={e.region ? true : undefined} aria-describedby={describedByFor("region", e.region)}>
                            <option value="" disabled>Choose…</option>
                            {REGIONS.map((region) => <option key={region}>{region}</option>)}
                        </select>
                    </FormField>
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                    <FormField id="contactTitle" label="Your position" placeholder="e.g. HR Officer" autoComplete="organization-title"
                        defaultValue={value("contactTitle")} errors={e.contactTitle} required />
                    <FormField id="website" label="Website (optional)" type="url" placeholder="https://" defaultValue={value("website")} errors={e.website} />
                </div>
                <FormField id="about" label="About the organization (optional)" errors={e.about}>
                    <textarea id="about" name="about" rows={4} defaultValue={value("about")} maxLength={1000}
                        className={cn(inputClass, "h-auto")} aria-describedby={describedByFor("about", e.about)} />
                </FormField>
            </div>
            <div className="flex border-t px-5 py-4 sm:px-8">
                <SubmitButton className="w-full sm:ml-auto sm:w-auto" pendingText="Sending…">{props.invited ? "Save and start hiring" : "Send for verification"}</SubmitButton>
            </div>
        </form>
    );
}

export default OnboardingForm;
