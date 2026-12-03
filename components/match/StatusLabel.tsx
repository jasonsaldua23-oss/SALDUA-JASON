import { Check, CircleHelp, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type MatchStatus = "met" | "unmet" | "unknown";

const STATUS = {
    met: { text: "Met", icon: Check, className: "bg-met/10 text-met" },
    unmet: { text: "Not met", icon: X, className: "bg-unmet/10 text-unmet" },
    unknown: { text: "Unknown", icon: CircleHelp, className: "bg-unknown/10 text-unknown" },
} as const;

// colour is always paired with an icon and a word
const StatusLabel = ({ status, className }: { status: MatchStatus, className?: string }) => {
    const { text, icon: Icon, className: tone } = STATUS[status];
    return (
        <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold", tone, className)}>
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            {text}
        </span>
    );
}

export default StatusLabel;
