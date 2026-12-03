"use client";
import SubmitButton from "@/components/forms/SubmitButton";
import { Button } from "@/components/ui/button";

// Cancel + Save at the bottom of a pop-up form
const FormButtons = ({ close, saveLabel = "Save" }: { close: () => void, saveLabel?: string }) => (
    <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
        <SubmitButton pendingText="Saving…">{saveLabel}</SubmitButton>
    </div>
);

export default FormButtons;
