"use client";
import { useState } from "react";
import { Camera, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

// A pop-up editor opened by a pencil (edit), plus (add) or text button.
// The form inside gets `close` to call once it has saved.
const EditDialog = ({ title, description, triggerLabel, trigger = "edit", children }: {
    title: string,
    description?: string,
    triggerLabel: string,
    trigger?: "edit" | "add" | "camera" | "button",
    children: (close: () => void) => React.ReactNode,
}) => {
    const [open, setOpen] = useState(false);
    const Icon = trigger === "add" ? Plus : trigger === "camera" ? Camera : Pencil;

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                {trigger === "button"
                    ? <Button variant="outline" size="sm">{triggerLabel}</Button>
                    : <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" aria-label={triggerLabel}>
                        <Icon className="h-5 w-5" aria-hidden="true" />
                    </Button>}
            </DialogTrigger>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    {description ? <DialogDescription>{description}</DialogDescription> : <DialogDescription className="sr-only">{title}</DialogDescription>}
                </DialogHeader>
                {open && children(() => setOpen(false))}
            </DialogContent>
        </Dialog>
    );
}

export default EditDialog;
