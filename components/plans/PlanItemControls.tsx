"use client";
import ActionButton from "@/components/forms/ActionButton";
import { addPlanItemToProfileAction, setPlanItemStatusAction } from "@/lib/actions/plans";
import type { PlanStatus } from "@/lib/planner";

// the next steps for one activity: start it, finish it, skip it, or put it back
const PlanItemControls = ({ itemId, status, label, canAddToProfile }: { itemId: number, status: PlanStatus, label: string, canAddToProfile: boolean }) => {
    const move = (to: PlanStatus, text: string, variant: "default" | "outline" | "ghost" = "outline") => (
        <ActionButton action={setPlanItemStatusAction.bind(null, itemId, to)} size="sm" variant={variant}
            aria-label={`${text}: ${label}`}>{text}</ActionButton>
    );
    return (
        <div className="flex flex-wrap gap-2">
            {status === "todo" && <>{move("doing", "Start")}{move("done", "Mark done", "default")}{move("skipped", "Skip for now", "ghost")}</>}
            {status === "doing" && <>{move("done", "Mark done", "default")}{move("todo", "Not started")}{move("skipped", "Skip for now", "ghost")}</>}
            {status === "done" && (
                <>
                    {canAddToProfile && (
                        <ActionButton action={addPlanItemToProfileAction.bind(null, itemId)} size="sm" aria-label={`Add to my profile: ${label}`}>
                            Add to my profile
                        </ActionButton>
                    )}
                    {move("doing", "Not done yet", "ghost")}
                </>
            )}
            {status === "skipped" && move("todo", "Put back in the plan")}
        </div>
    );
}

export default PlanItemControls;
