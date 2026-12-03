import { TriangleAlert } from "lucide-react";
import ScoreBar from "@/components/match/ScoreBar";
import StatusLabel from "@/components/match/StatusLabel";
import type { MatchResult } from "@/lib/matching";

// "Why this match": score, the segmented bar, and every requirement with met / not met / unknown
const MatchBreakdown = ({ match }: { match: MatchResult }) => (
    <section aria-labelledby="match-heading" className="rounded-2xl border bg-card p-5">
        <div className="flex items-start justify-between gap-4">
            <div>
                <p className="group-label">Why this match</p>
                <h2 id="match-heading" className="mt-1 font-semibold">{match.summary}</h2>
            </div>
            <div className="shrink-0 text-right">
                <p className="tabular text-3xl font-extrabold text-primary">{match.score}%</p>
                {match.upTo > match.score && <p className="text-xs text-muted-foreground">up to {match.upTo}%</p>}
            </div>
        </div>
        <ScoreBar className="mt-4" parts={match.parts.map((part) => ({ label: part.label, weight: part.points, earned: part.earned, possible: part.possible }))} />
        <p className="mt-1.5 text-xs text-muted-foreground">
            {match.parts.map((part) => `${part.label} ${Math.round(part.points)}`).join(" · ")}. Striped = not filled in yet.
        </p>

        {match.missingRequired.length > 0 && (
            <p role="note" className="mt-4 flex items-start gap-2 rounded-md border border-unmet/30 bg-unmet/5 px-3 py-2 text-sm">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-unmet" aria-hidden="true" />
                This job requires {match.missingRequired.join(", ")}. It ranks lower in your list until you hold it.
            </p>
        )}

        <div className="mt-4 space-y-4">
            {match.parts.map((part) => (
                <div key={part.key}>
                    <h3 className="flex items-baseline justify-between text-sm font-semibold">
                        {part.label}
                        <span className="tabular font-normal text-muted-foreground">{Math.round(part.points * part.earned)} of {Math.round(part.points)} points</span>
                    </h3>
                    <ul className="mt-1 divide-y">
                        {part.items.map((item) => (
                            <li key={item.key} className="flex items-start justify-between gap-3 py-2">
                                <div className="min-w-0">
                                    <p className="text-sm font-medium">{item.label} <span className="ml-1 text-xs font-normal text-muted-foreground">{item.tag}</span></p>
                                    <p className="text-xs text-muted-foreground">{item.detail}</p>
                                </div>
                                <StatusLabel status={item.status} />
                            </li>
                        ))}
                    </ul>
                </div>
            ))}
        </div>
        <p className="mt-4 text-xs text-muted-foreground">The score shows how you line up with the stated requirements. It is not a prediction of being hired.</p>
    </section>
);

export default MatchBreakdown;
