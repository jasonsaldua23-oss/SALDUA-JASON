import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

// One number on a dashboard: what it counts on top, the number below. When there is a list behind the number,
// the whole tile opens it (so every count leads somewhere useful).
const StatTile = ({ label, value, href, className }: {
    label: string,
    value: number | string,
    href?: string,
    className?: string,
}) => {
    const body = (
        <>
            <span className="flex items-start justify-between gap-2 text-[0.8125rem] leading-snug text-muted-foreground">
                {label}
                {href && <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground/60 transition-colors group-hover:text-primary" aria-hidden="true" />}
            </span>
            {/* pinned to the bottom, so the numbers in a row line up even when one label takes two lines */}
            <span className="tabular mt-auto block pt-2 text-[1.75rem] font-semibold leading-none tracking-tight text-foreground">{value}</span>
        </>
    );
    const tile = "flex h-full flex-col rounded-xl border bg-card p-4";
    return href
        ? <Link href={href} className={cn(tile, "group transition-colors hover:border-muted-foreground/40", className)}>{body}</Link>
        : <div className={cn(tile, className)}>{body}</div>;
}

export default StatTile;
