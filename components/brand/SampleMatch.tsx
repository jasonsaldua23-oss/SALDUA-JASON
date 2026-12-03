import ScoreBar from "@/components/match/ScoreBar";
import StatusLabel, { type MatchStatus } from "@/components/match/StatusLabel";
import { cn } from "@/lib/utils";

// A worked example of the proposal's scoring rules (skills 50, credentials 20, experience 20, preferences 10):
// skills 3/3 weight met -> 50; required credential missing -> 0; experience unknown -> 0 (up to 20);
// career area met, region not -> 7 of 10. Total 57, up to 77.
const sampleRows: { status: MatchStatus, item: string, detail: string }[] = [
    { status: "met", item: "Bookkeeping and financial records", detail: "Working level (needs Working)" },
    { status: "unmet", item: "PRC Certified Public Accountant (CPA) license", detail: "Required credential, not held" },
    { status: "unknown", item: "1+ year in Accounting & Finance", detail: "Work history not added yet" },
];

// What Skillbridge does, shown rather than told: one job's match with its reasons (on the home and sign-in pages)
const SampleMatch = ({ className }: { className?: string }) => (
    <figure className={cn("rounded-2xl border bg-card p-5 shadow-[0_8px_24px_-12px_rgba(20,32,27,0.18)]", className)} aria-labelledby="sample-match-caption">
        <div className="flex items-start justify-between gap-4">
            <div>
                <p className="text-xs font-medium text-muted-foreground">Why this match</p>
                <p className="mt-1 text-lg font-semibold">Junior Accountant</p>
                <p className="text-sm text-muted-foreground">Metro Manila · Full-time</p>
            </div>
            <div className="text-right">
                <p className="tabular text-3xl font-bold text-primary">57%</p>
                <p className="text-xs text-muted-foreground">up to 77%</p>
            </div>
        </div>
        <ScoreBar className="mt-4" parts={[
            { label: "Skills", weight: 50, earned: 1, possible: 1 },
            { label: "Credentials", weight: 20, earned: 0, possible: 0 },
            { label: "Experience", weight: 20, earned: 0, possible: 1 },
            { label: "Preferences", weight: 10, earned: 0.7, possible: 0.7 },
        ]} />
        <ul className="mt-5 divide-y">
            {sampleRows.map((row) => (
                <li key={row.item} className="flex items-start justify-between gap-3 py-3">
                    <div>
                        <p className="text-sm font-medium">{row.item}</p>
                        <p className="text-xs text-muted-foreground">{row.detail}</p>
                    </div>
                    <StatusLabel status={row.status} />
                </li>
            ))}
        </ul>
        <figcaption id="sample-match-caption" className="mt-2 text-xs text-muted-foreground">
            Sample only. A missing required credential moves a job lower in your list, even with a good score.
        </figcaption>
    </figure>
);

export default SampleMatch;
