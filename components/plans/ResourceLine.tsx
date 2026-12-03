import { BookOpen, ExternalLink } from "lucide-react";
import type { IResource } from "@/models/plan.model";

// a reviewed learning resource, or a pointer to career services when there is none
const ResourceLine = ({ resource, hours }: { resource: IResource | null | undefined, hours?: number | null }) => {
    if (!resource) {
        return <p className="text-xs text-muted-foreground">No reviewed resource yet. Ask career services for a suggestion.</p>;
    }
    const facts = [resource.provider, resource.format, resource.cost, hours ?? resource.hours ? `about ${hours ?? resource.hours} hours` : ""].filter(Boolean);
    return (
        <p className="flex items-start gap-1.5 text-xs">
            <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span>
                {resource.url
                    ? <a href={resource.url} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline-offset-2 hover:underline">
                        {resource.title}<ExternalLink className="ml-0.5 inline h-3 w-3" aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span>
                    </a>
                    : <span className="font-medium">{resource.title}</span>}
                {facts.length > 0 && <span className="text-muted-foreground"> · {facts.join(" · ")}</span>}
            </span>
        </p>
    );
}

export default ResourceLine;
