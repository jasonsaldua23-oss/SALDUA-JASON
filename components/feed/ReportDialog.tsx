"use client";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { TextAreaField } from "@/components/forms/fields";
import { useSaveForm } from "@/components/forms/useSaveForm";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { reportAction } from "@/lib/actions/feed";
import { REPORT_REASONS } from "@/lib/constants";
import type { ReportTarget } from "@/models/post.model";

const ReportForm = ({ target, id, close }: { target: ReportTarget, id: number, close: () => void }) => {
    const [state, formAction] = useSaveForm(reportAction.bind(null, target, id), close);
    const errors = state.errors ?? {};
    return (
        <form action={formAction} className="space-y-4" noValidate>
            <FormMessage message={state.ok ? undefined : state.message} />
            <fieldset aria-describedby={errors.reason ? "reason-error" : undefined}>
                <legend className="mb-2 text-sm font-medium">Why are you reporting this?</legend>
                <div className="space-y-1.5">
                    {REPORT_REASONS.map((reason) => (
                        <label key={reason} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-accent">
                            <input type="radio" name="reason" value={reason} defaultChecked={state.values?.reason === reason} className="h-4 w-4 accent-[hsl(var(--primary))]" />
                            {reason}
                        </label>
                    ))}
                </div>
                {errors.reason && <p id="reason-error" className="mt-1.5 text-xs font-medium text-destructive">{errors.reason[0]}</p>}
            </fieldset>
            <TextAreaField id="details" label="Anything else career services should know? (optional)" rows={3} maxLength={500}
                defaultValue={state.values?.details} errors={errors.details} />
            <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
                <SubmitButton pendingText="Sending…">Send report</SubmitButton>
            </div>
        </form>
    );
}

// controlled from a menu: the menu item opens it
const ReportDialog = ({ target, id, open, onOpenChange }: { target: ReportTarget, id: number, open: boolean, onOpenChange: (open: boolean) => void }) => (
    <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
            <DialogHeader>
                <DialogTitle>Report this {target}</DialogTitle>
                <DialogDescription>Career services reviews every report. The person is not told who reported them.</DialogDescription>
            </DialogHeader>
            {open && <ReportForm target={target} id={id} close={() => onOpenChange(false)} />}
        </DialogContent>
    </Dialog>
);

export default ReportDialog;
