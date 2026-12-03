"use client";
import { useState } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";

// The job filters. On computers they are always open beside the results. On phones they fold behind one button, so the
// jobs themselves are the first thing on screen; the button says how many filters are on.
const FilterPanel = ({ activeCount, children }: { activeCount: number, children: React.ReactNode }) => {
    const [open, setOpen] = useState(false);
    return (
        <div>
            <button type="button" aria-expanded={open} aria-controls="job-filters" onClick={() => setOpen((value) => !value)}
                className="flex h-10 w-full items-center gap-2 rounded-lg border border-input bg-card px-3 text-sm font-medium transition-colors hover:bg-accent lg:hidden">
                <SlidersHorizontal className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                Filters
                {activeCount > 0 && (
                    <span className="tabular rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground">
                        {activeCount}<span className="sr-only"> on</span>
                    </span>
                )}
                <ChevronDown className={cn("ml-auto h-4 w-4 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden="true" />
            </button>
            <div id="job-filters" className={cn(open ? "mt-3 block" : "hidden", "lg:mt-0 lg:block")}>{children}</div>
        </div>
    );
}

export default FilterPanel;
