"use client";
// Editors for the top of the profile: intro, about, organization, photo and cover image
import { useEffect, useState } from "react";
import { ImageIcon } from "lucide-react";
import FormField, { describedByFor } from "@/components/forms/FormField";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { SelectField, TextAreaField } from "@/components/forms/fields";
import { useSaveForm } from "@/components/forms/useSaveForm";
import {
    removeImageAction, saveAboutAction, saveIntroAction, saveOrganizationAction, uploadImageAction,
} from "@/lib/actions/profile";
import { REGIONS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { IEmployerDetails } from "@/models/profile.model";
import DeleteButton from "./DeleteButton";
import EditDialog from "./EditDialog";
import FormButtons from "./FormButtons";

// ---------- intro ----------

type Intro = { firstName: string, lastName: string, headline: string, location: string };

const IntroForm = ({ intro, close }: { intro: Intro, close: () => void }) => {
    const [state, formAction] = useSaveForm(saveIntroAction, close);
    const e = state.errors ?? {};
    const v = (key: keyof Intro) => state.values?.[key] ?? intro[key];

    return (
        <form action={formAction} className="space-y-4" noValidate>
            <FormMessage message={state.ok ? undefined : state.message} />
            <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="firstName" label="First name" defaultValue={v("firstName")} errors={e.firstName} autoComplete="given-name" required />
                <FormField id="lastName" label="Last name" defaultValue={v("lastName")} errors={e.lastName} autoComplete="family-name" required />
            </div>
            <FormField id="headline" label="Headline" defaultValue={v("headline")} errors={e.headline} maxLength={220}
                hint="One line about you, e.g. “Production Technician · Machine Technology graduate”." />
            <FormField id="location" label="Location" defaultValue={v("location")} errors={e.location} maxLength={100} placeholder="e.g. Malolos, Bulacan" />
            <FormButtons close={close} />
        </form>
    );
}

export const IntroEditor = ({ intro }: { intro: Intro }) => (
    <EditDialog title="Edit intro" triggerLabel="Edit intro">
        {(close) => <IntroForm intro={intro} close={close} />}
    </EditDialog>
);

// ---------- about ----------

const AboutForm = ({ about, close }: { about: string, close: () => void }) => {
    const [state, formAction] = useSaveForm(saveAboutAction, close);
    return (
        <form action={formAction} className="space-y-4" noValidate>
            <TextAreaField id="about-summary" name="about" label="About" rows={8} maxLength={2600} defaultValue={state.values?.about ?? about} errors={state.errors?.about}
                hint="Your strengths, the work you enjoy and what you are looking for. Up to 2,600 characters." />
            <FormButtons close={close} />
        </form>
    );
}

export const AboutEditor = ({ about }: { about: string }) => (
    <EditDialog title="Edit About" triggerLabel={about ? "Edit About" : "Add an About summary"} trigger={about ? "edit" : "add"}>
        {(close) => <AboutForm about={about} close={close} />}
    </EditDialog>
);

// ---------- organization (employers) ----------

const OrganizationForm = ({ org, close }: { org: IEmployerDetails, close: () => void }) => {
    const [state, formAction] = useSaveForm(saveOrganizationAction, close);
    const e = state.errors ?? {};
    const v = (key: keyof IEmployerDetails) => state.values?.[key] ?? org[key];

    return (
        <form action={formAction} className="space-y-4" noValidate>
            <FormMessage message={state.ok ? undefined : state.message} />
            <FormField id="orgName" label="Organization name" defaultValue={v("orgName")} errors={e.orgName} required />
            <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="industry" label="Industry" defaultValue={v("industry")} errors={e.industry} required />
                <SelectField id="region" label="Location" options={REGIONS} defaultValue={v("region")} errors={e.region} />
            </div>
            <FormField id="website" label="Website (optional)" type="url" placeholder="https://" defaultValue={v("website")} errors={e.website} />
            <FormField id="contactTitle" label="Your position" defaultValue={v("contactTitle")} errors={e.contactTitle} required />
            <TextAreaField id="org-about" name="about" label="About the organization" rows={5} maxLength={1000} defaultValue={v("about")} errors={e.about} />
            <FormButtons close={close} />
        </form>
    );
}

export const OrganizationEditor = ({ org }: { org: IEmployerDetails }) => (
    <EditDialog title="Edit organization" triggerLabel="Edit organization">
        {(close) => <OrganizationForm org={org} close={close} />}
    </EditDialog>
);

// ---------- photo and cover image ----------

const MAX_BYTES = 4 * 1024 * 1024;

const ImageForm = ({ kind, currentUrl, close }: { kind: "photo" | "banner", currentUrl: string | null, close: () => void }) => {
    const [state, upload] = useSaveForm(uploadImageAction.bind(null, kind), close);
    const [preview, setPreview] = useState<string | null>(null);
    const [tooBig, setTooBig] = useState(false);
    const shown = preview ?? currentUrl;
    const errors = tooBig ? ["Use an image of 4 MB or less."] : state.errors?.image;
    const hint = kind === "photo"
        ? "A clear, friendly photo of your face. JPG, PNG or WebP, up to 4 MB."
        : "Shown softly behind your name. A wide image works best. JPG, PNG or WebP, up to 4 MB.";

    useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

    const choose = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        setTooBig(!!file && file.size > MAX_BYTES);
        setPreview(file && file.size <= MAX_BYTES ? URL.createObjectURL(file) : null);
    }

    return (
        <div className="space-y-4">
            <div className={cn("relative mx-auto flex items-center justify-center overflow-hidden bg-muted text-muted-foreground",
                kind === "photo" ? "h-40 w-40 rounded-[30%]" : "aspect-[3/1] w-full rounded-lg")}>
                {shown
                    // eslint-disable-next-line @next/next/no-img-element -- the current image or a local preview of the chosen file
                    ? <img src={shown} alt={kind === "photo" ? "Your profile photo" : "Your cover image"} className="absolute inset-0 h-full w-full object-cover" />
                    : <ImageIcon className="h-8 w-8" aria-hidden="true" />}
            </div>
            <form action={upload} className="space-y-4">
                <FormField id="image" label={kind === "photo" ? "Choose a photo" : "Choose a cover image"} errors={errors} hint={hint}>
                    <input id="image" name="image" type="file" accept="image/jpeg,image/png,image/webp" onChange={choose}
                        className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-secondary file:px-4 file:py-2 file:text-sm file:font-semibold file:text-primary hover:file:bg-accent"
                        aria-invalid={errors?.length ? true : undefined} aria-describedby={describedByFor("image", errors, hint)} />
                </FormField>
                <div className="flex justify-end">
                    <SubmitButton disabled={!preview} pendingText="Uploading…">Save</SubmitButton>
                </div>
            </form>
            {currentUrl && (
                <div className="border-t pt-3">
                    <DeleteButton action={removeImageAction.bind(null, kind)} label={kind === "photo" ? "Remove photo" : "Remove cover image"} onDeleted={close} />
                </div>
            )}
        </div>
    );
}

export const ImageEditor = ({ kind, currentUrl }: { kind: "photo" | "banner", currentUrl: string | null }) => (
    <EditDialog title={kind === "photo" ? "Profile photo" : "Cover image"} triggerLabel={kind === "photo" ? "Change profile photo" : "Change cover image"} trigger="camera">
        {(close) => <ImageForm kind={kind} currentUrl={currentUrl} close={close} />}
    </EditDialog>
);
