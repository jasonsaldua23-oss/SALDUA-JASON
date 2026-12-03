import { cn } from "@/lib/utils";
import FormField, { describedByFor, inputClass } from "./FormField";

// name: the field's name in the sent form, when it must differ from the id (an id has to be unique on the page)
export const TextAreaField = ({ id, name, label, errors, hint, rows = 4, maxLength, defaultValue, placeholder }: {
    id: string, name?: string, label: string, errors?: string[], hint?: string, rows?: number, maxLength?: number, defaultValue?: string, placeholder?: string,
}) => (
    <FormField id={id} label={label} errors={errors} hint={hint}>
        <textarea id={id} name={name ?? id} rows={rows} maxLength={maxLength} defaultValue={defaultValue} placeholder={placeholder}
            className={cn(inputClass, "h-auto")} aria-invalid={errors?.length ? true : undefined}
            aria-describedby={describedByFor(id, errors, hint)} />
    </FormField>
);

export const SelectField = ({ id, label, errors, hint, options, defaultValue, placeholder = "Choose…" }: {
    id: string, label: string, errors?: string[], hint?: string, options: readonly string[], defaultValue?: string, placeholder?: string,
}) => (
    <FormField id={id} label={label} errors={errors} hint={hint}>
        <select id={id} name={id} defaultValue={defaultValue ?? ""} className={inputClass}
            aria-invalid={errors?.length ? true : undefined} aria-describedby={describedByFor(id, errors, hint)}>
            <option value="" disabled>{placeholder}</option>
            {options.map((option) => <option key={option}>{option}</option>)}
        </select>
    </FormField>
);
