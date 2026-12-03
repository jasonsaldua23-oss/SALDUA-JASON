import { inputClass } from "@/components/forms/FormField";
import { Button } from "@/components/ui/button";

// search words plus all / reported / hidden, for the posts and jobs lists
const ModerationFilters = ({ q, show, label }: { q?: string, show: string, label: string }) => (
    <form method="get" role="search" className="flex flex-wrap items-end gap-2">
        <div className="min-w-[12rem] flex-1 space-y-1">
            <label htmlFor="q" className="text-sm font-medium">{label}</label>
            <input id="q" name="q" type="search" defaultValue={q} className={inputClass} />
        </div>
        <div className="space-y-1">
            <label htmlFor="show" className="text-sm font-medium">Show</label>
            <select id="show" name="show" defaultValue={show} className={inputClass}>
                <option value="all">All</option>
                <option value="reported">With open reports</option>
                <option value="hidden">Hidden</option>
            </select>
        </div>
        <Button type="submit" variant="outline">Filter</Button>
    </form>
);

export default ModerationFilters;
