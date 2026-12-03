import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

// what a list or page shows when it has nothing yet: what it means and what to do next
const EmptyState = ({ icon: Icon, title, children, action, className }: {
    icon: LucideIcon,
    title: string,
    children?: React.ReactNode,
    action?: React.ReactNode,
    className?: string,
}) => {
    return (
        <div className={cn("flex flex-col items-center px-6 py-12 text-center", className)}>
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-secondary text-primary">
                <Icon className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="text-base font-semibold">{title}</h2>
            {children && <div className="mt-1 max-w-sm text-sm text-muted-foreground">{children}</div>}
            {action && <div className="mt-5">{action}</div>}
        </div>
    );
}

export default EmptyState;
