import { CircleAlert, CircleCheck } from "lucide-react";
import { cn } from "@/lib/utils";

// form-level message: success in green, problems in red; announced to screen readers
const FormMessage = ({ message, ok, className }: { message?: string, ok?: boolean, className?: string }) => {
    if (!message) return null;
    const Icon = ok ? CircleCheck : CircleAlert;

    return (
        <div role={ok ? "status" : "alert"} className={cn(
            "flex items-start gap-2 rounded-md border px-3 py-2.5 text-sm",
            ok ? "border-met/30 bg-met/5 text-met" : "border-destructive/30 bg-destructive/5 text-destructive",
            className
        )}>
            <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>{message}</p>
        </div>
    );
}

export default FormMessage;
