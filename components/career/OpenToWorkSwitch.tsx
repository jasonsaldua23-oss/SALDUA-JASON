"use client";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { setOpenToWorkAction } from "@/lib/actions/hiring";

// graduates only: whether employers can find them in "Find candidates" and invite them to apply
const OpenToWorkSwitch = ({ open, canUse }: { open: boolean, canUse: boolean }) => {
    const [optimisticOpen, setOptimisticOpen] = useState(open);
    const [, startTransition] = useTransition();
    useEffect(() => { setOptimisticOpen(open); }, [open]);

    const toggle = () => {
        const next = !optimisticOpen;
        setOptimisticOpen(next);
        startTransition(async () => {
            const result = await setOpenToWorkAction(next, {});
            if (!result.ok) {
                setOptimisticOpen(open);
                toast.error(result.message ?? "Could not update Open to Work.");
                return;
            }
            if (result.message) toast.success(result.message);
        });
    };

    return (
        <Button type="button" role="switch" aria-checked={optimisticOpen} disabled={!canUse}
            variant={optimisticOpen ? "default" : "outline"} onClick={toggle}>
            {optimisticOpen ? "On: employers can find me" : "Off: let employers find me"}
        </Button>
    );
};

export default OpenToWorkSwitch;
