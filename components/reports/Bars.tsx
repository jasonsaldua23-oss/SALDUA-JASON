const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

// Horizontal bars with the count and percent written out, so the numbers never depend on colour alone.
// A count of null is hidden (either fewer than minGroup, or suppressed to protect a small group).
const Bars = ({ rows, total, minGroup }: { rows: { label: string, count: number | null, suppressedLabel?: string }[], total: number, minGroup?: number }) => (
    <ul className="space-y-3">
        {rows.map(({ label, count, suppressedLabel }) => (
            <li key={label} className="space-y-1 text-sm">
                <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate" title={label}>{label}</span>
                    <span className="tabular shrink-0 text-right text-xs text-muted-foreground">
                        {count === null ? (suppressedLabel ?? `fewer than ${minGroup ?? 5}`) : `${count} · ${percent(count, total)}%`}
                    </span>
                </div>
                <span className="block h-2.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
                    {count !== null && <span className="block h-full rounded-full bg-primary" style={{ width: `${percent(count, total)}%` }} />}
                </span>
            </li>
        ))}
    </ul>
);

export default Bars;
