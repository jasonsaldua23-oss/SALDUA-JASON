import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";

// The top of every page, built the same way everywhere: an optional way back, the page title, one line on what the
// page is for, and the page's main actions on the right (below the title on phones).
const PageHeader = ({ title, description, actions, back, id, className, children }: {
    title: React.ReactNode,
    description?: React.ReactNode,
    actions?: React.ReactNode,
    back?: { href: string, label: string },
    id?: string,
    className?: string,
    children?: React.ReactNode,
}) => (
    <header className={cn("mb-6 space-y-3", className)}>
        {back && (
            <Link href={back.href}
                className="-ml-1 inline-flex items-center gap-1 rounded-md px-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />{back.label}
            </Link>
        )}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
                <h1 id={id} className="page-title">{title}</h1>
                {description && <div className="page-description">{description}</div>}
            </div>
            {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
        </div>
        {children}
    </header>
);

export default PageHeader;
