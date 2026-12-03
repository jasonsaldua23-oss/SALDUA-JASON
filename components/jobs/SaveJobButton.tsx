"use client";
import { useEffect, useState, useTransition } from "react";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { toggleSaveJobAction } from "@/lib/actions/jobs";

const SaveJobButton = ({ jobId, saved, size = "sm" }: { jobId: number, saved: boolean, size?: "sm" | "default" }) => {
    const [optimisticSaved, setOptimisticSaved] = useState(saved);
    const [, startTransition] = useTransition();
    useEffect(() => { setOptimisticSaved(saved); }, [saved]);

    const toggle = () => {
        const next = !optimisticSaved;
        setOptimisticSaved(next);
        startTransition(async () => {
            const result = await toggleSaveJobAction(jobId, {});
            if (!result.ok) {
                setOptimisticSaved(saved);
                toast.error(result.message ?? "Could not update saved job.");
                return;
            }
            if (result.message) toast.success(result.message);
        });
    };

    return (
        <Button type="button" size={size} variant="outline" aria-pressed={optimisticSaved} onClick={toggle} data-guest-reason="save jobs for later">
            {optimisticSaved ? <BookmarkCheck className="mr-1.5 h-4 w-4" aria-hidden="true" /> : <Bookmark className="mr-1.5 h-4 w-4" aria-hidden="true" />}
            {optimisticSaved ? "Saved" : "Save"}
        </Button>
    );
};

export default SaveJobButton;
