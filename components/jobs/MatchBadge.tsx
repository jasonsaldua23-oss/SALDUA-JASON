import { TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

// a job's match for the viewer in lists: colour plus words, never colour alone
const MatchBadge = ({ score, missingRequired }: { score: number, missingRequired: boolean }) => (
    <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular",
        missingRequired ? "bg-unmet/10 text-unmet" : score >= 70 ? "bg-met/10 text-met" : score >= 40 ? "bg-unknown/10 text-unknown" : "bg-muted text-muted-foreground")}>
        {missingRequired && <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />}
        {score}% match{missingRequired && <span className="sr-only">, a required credential is missing</span>}
    </span>
);

export default MatchBadge;
