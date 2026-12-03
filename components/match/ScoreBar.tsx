import { cn } from "@/lib/utils";

export type ScorePart = {
    label: string,
    weight: number,     // share of the bar, out of 100
    earned: number,     // 0..1 of this part already met
    possible: number,   // 0..1 that could be met once unknowns are confirmed
};

// One segment per scoring part, sized by its weight: solid = earned, striped amber = could be earned once unknowns are filled in
const UNKNOWN_STRIPE = "repeating-linear-gradient(-45deg, hsl(var(--unknown) / 0.85) 0 3px, hsl(var(--unknown) / 0.2) 3px 6px)";

const ScoreBar = ({ parts, className }: { parts: ScorePart[], className?: string }) => {
    return (
        <div className={cn("flex h-2.5 w-full gap-0.5", className)} role="img"
            aria-label={parts.map((p) => `${p.label} ${Math.round(p.earned * p.weight)} of ${p.weight}`).join(", ")}>
            {parts.map((part) => (
                <div key={part.label} className="relative overflow-hidden rounded-full bg-muted" style={{ width: `${part.weight}%` }}>
                    <div className="absolute inset-y-0 left-0" style={{ width: `${part.possible * 100}%`, backgroundImage: UNKNOWN_STRIPE }} />
                    <div className="absolute inset-y-0 left-0 bg-primary" style={{ width: `${part.earned * 100}%` }} />
                </div>
            ))}
        </div>
    );
}

export default ScoreBar;
