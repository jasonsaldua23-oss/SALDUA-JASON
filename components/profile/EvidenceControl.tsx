"use client";
import { useState } from "react";
import { BadgeCheck, Clock, FileText, Undo2 } from "lucide-react";
import FormField, { describedByFor } from "@/components/forms/FormField";
import SubmitButton from "@/components/forms/SubmitButton";
import { useSaveForm } from "@/components/forms/useSaveForm";
import ActionButton from "@/components/forms/ActionButton";
import { removeEvidenceAction, uploadEvidenceAction } from "@/lib/actions/evidence";
import type { EvidenceStatus } from "@/models/evidence.model";
import EditDialog from "./EditDialog";

const MAX_PROOF_BYTES = 4 * 1024 * 1024;

const UploadForm = ({ certificationId, close }: { certificationId: number, close: () => void }) => {
    const [state, formAction] = useSaveForm(uploadEvidenceAction.bind(null, certificationId), close);
    const [sizeError, setSizeError] = useState<string>();
    const id = `proof-${certificationId}`;
    const hint = "JPG, PNG, WebP or PDF, up to 4 MB. Only you and career services can open it; employers only see that it was checked.";
    const errors = sizeError ? [sizeError] : state.errors?.proof;
    const onFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (file && file.size > MAX_PROOF_BYTES) {
            setSizeError("Use a file of 4 MB or less.");
            event.target.value = "";
            return;
        }
        setSizeError(undefined);
    };
    return (
        <form action={formAction} className="space-y-4" noValidate>
            <FormField id={id} label="Photo or PDF of the certificate or licence" errors={errors} hint={hint}>
                <input id={id} name="proof" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={onFileChange}
                    className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-secondary file:px-4 file:py-2 file:text-sm file:font-semibold file:text-primary hover:file:bg-accent"
                    aria-invalid={errors?.length ? true : undefined} aria-describedby={describedByFor(id, errors, hint)} />
            </FormField>
            <SubmitButton pendingText="Sending…" disabled={!!sizeError}>Send for checking</SubmitButton>
        </form>
    );
}

// The owner's view of a certificate's proof: its review status, and adding, replacing or removing it.
const EvidenceControl = ({ certificationId, name, status, note, fileUrl }: {
    certificationId: number, name: string, status: EvidenceStatus | null, note: string, fileUrl: string | null,
}) => (
    <div className="mt-2 space-y-1.5">
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
            {status === "approved" && <><BadgeCheck className="h-3.5 w-3.5 text-met" aria-hidden="true" /><span className="font-medium text-met">Checked by career services</span></>}
            {status === "pending" && <><Clock className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" /><span className="text-muted-foreground">Proof waiting for career services</span></>}
            {status === "returned" && <><Undo2 className="h-3.5 w-3.5 text-unmet" aria-hidden="true" /><span className="font-medium text-unmet">Proof returned{note ? `: “${note}”` : ""}</span></>}
            {status === null && <span className="text-muted-foreground">Not checked yet. Add a photo or PDF so career services can confirm it.</span>}
            {fileUrl && <a href={fileUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary underline-offset-2 hover:underline">
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />Your file<span className="sr-only"> (opens in a new tab)</span></a>}
        </p>
        <div className="flex flex-wrap gap-2">
            <EditDialog trigger="button" triggerLabel={status ? "Replace proof" : "Add proof"} title={`Proof of ${name}`}
                description="Career services compares it with the details you gave and marks the item as checked.">
                {(close) => <UploadForm certificationId={certificationId} close={close} />}
            </EditDialog>
            {status && status !== "approved" && (
                <ActionButton action={removeEvidenceAction.bind(null, certificationId)} variant="ghost" size="sm" pendingText="Removing…"
                    aria-label={`Remove the proof of ${name}`}>Remove proof</ActionButton>
            )}
        </div>
    </div>
);

export default EvidenceControl;
