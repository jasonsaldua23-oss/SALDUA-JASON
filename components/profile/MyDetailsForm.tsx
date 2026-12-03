"use client";
import { useState } from "react";
import { useFormState } from "react-dom";
import FormField, { describedByFor, inputClass } from "@/components/forms/FormField";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { saveMyDetailsAction } from "@/lib/actions/profile";
import { EMPLOYMENT_STATUSES } from "@/lib/constants";
import type { FormState } from "@/lib/forms";
import { hasJob } from "@/lib/personal";

// how each employment status reads on the form
const STATUS_LABELS: Record<(typeof EMPLOYMENT_STATUSES)[number], string> = {
    "Employed, relevant field": "Employed, in work related to my degree",
    "Employed, other field": "Employed, in another field",
    "Self-employed": "Self-employed or freelance",
    "Seeking employment": "Not working now, looking for work",
};

// a graduate's sign-up details, kept up to date: contact, where they live, and their work now and next
const MyDetailsForm = ({ saved }: { saved: Record<string, string> }) => {
    const [state, formAction] = useFormState(saveMyDetailsAction, {} as FormState);
    const [status, setStatus] = useState(saved.employmentStatus ?? "");
    const e = state.errors ?? {};
    const value = (key: string) => state.values?.[key] ?? saved[key] ?? "";
    const selfEmployed = status === "Self-employed";

    return (
        <form action={formAction} className="space-y-4" noValidate>
            <FormMessage message={state.message} ok={state.ok} />
            <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="birthDate" label="Date of birth" type="date" autoComplete="bday" defaultValue={value("birthDate")} errors={e.birthDate} required />
                <FormField id="mobile" label="Mobile number" type="tel" inputMode="tel" autoComplete="tel" defaultValue={value("mobile")} errors={e.mobile} required />
            </div>
            <FormField id="location" label="Where you live now" placeholder="City or municipality, and province"
                defaultValue={value("location")} errors={e.location} required />
            <FormField id="employmentStatus" label="Are you working now?" errors={e.employmentStatus}>
                <select id="employmentStatus" name="employmentStatus" value={status} onChange={(event) => setStatus(event.target.value)} className={inputClass}
                    aria-invalid={e.employmentStatus ? true : undefined} aria-describedby={describedByFor("employmentStatus", e.employmentStatus)}>
                    <option value="" disabled>Choose…</option>
                    {EMPLOYMENT_STATUSES.map((option) => <option key={option} value={option}>{STATUS_LABELS[option]}</option>)}
                </select>
            </FormField>
            {hasJob(status) && (
                <div className="grid gap-4 sm:grid-cols-2">
                    <FormField id="jobTitle" label={selfEmployed ? "Work you do" : "Job title"} defaultValue={value("jobTitle")} errors={e.jobTitle} required />
                    <FormField id="employerName" label={selfEmployed ? "Business name" : "Employer"} defaultValue={value("employerName")} errors={e.employerName} required />
                </div>
            )}
            <FormField id="careerGoal" label="Job you are aiming for" hint="Your preferred career path: the role you want next."
                defaultValue={value("careerGoal")} errors={e.careerGoal} required />
            <SubmitButton pendingText="Saving…">Save my details</SubmitButton>
        </form>
    );
}

export default MyDetailsForm;
