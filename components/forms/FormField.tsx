import { cn } from "@/lib/utils";

// Every text box and drop-down: the same height and corners as a button, a darker edge on hover, red when invalid
export const inputClass =
    "flex h-10 w-full rounded-lg border border-input bg-card px-3 py-2 text-sm transition-colors placeholder:text-muted-foreground/80 hover:border-muted-foreground/50 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive";

// Label + control + hint + errors, wired together for screen readers.
// Pass `children` to supply your own control (select, textarea, password box); it receives the same id.
const FormField = ({ id, label, errors, hint, className, children, ...inputProps }: {
    id: string,
    label: string,
    errors?: string[],
    hint?: string,
    className?: string,
    children?: React.ReactNode,
} & React.InputHTMLAttributes<HTMLInputElement>) => {
    const describedBy = describedByFor(id, errors, hint);

    return (
        <div className={cn("space-y-1.5", className)}>
            <label htmlFor={id} className="block text-sm font-medium">{label}</label>
            {children ?? (
                <input id={id} name={id} className={inputClass} aria-invalid={errors?.length ? true : undefined}
                    aria-describedby={describedBy} {...inputProps} />
            )}
            {hint && <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p>}
            {errors?.length ? (
                <p id={`${id}-error`} className="text-xs font-medium text-destructive">{errors[0]}</p>
            ) : null}
        </div>
    );
}

export const describedByFor = (id: string, errors?: string[], hint?: string) =>
    [hint && `${id}-hint`, errors?.length && `${id}-error`].filter(Boolean).join(" ") || undefined;

export default FormField;
