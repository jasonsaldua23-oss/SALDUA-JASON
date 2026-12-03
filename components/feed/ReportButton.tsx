"use client";
import { useState } from "react";
import { Flag } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ReportTarget } from "@/models/post.model";
import ReportDialog from "./ReportDialog";

// a small "Report" button for pages (a job, a profile); posts and comments use their menus instead
const ReportButton = ({ target, id, label }: { target: ReportTarget, id: number, label: string }) => {
    const [open, setOpen] = useState(false);
    return (
        <>
            <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setOpen(true)} aria-label={label} data-guest-reason="report something that looks wrong">
                <Flag className="mr-1.5 h-4 w-4" aria-hidden="true" />Report
            </Button>
            <ReportDialog target={target} id={id} open={open} onOpenChange={setOpen} />
        </>
    );
}

export default ReportButton;
