"use client";
import FormMessage from "@/components/forms/FormMessage";
import { useSaveForm } from "@/components/forms/useSaveForm";
import { savePreferencesAction } from "@/lib/actions/profile";
import { CAREER_AREAS, REGIONS } from "@/lib/constants";
import EditDialog from "./EditDialog";
import FormButtons from "./FormButtons";

const CheckboxGroup = ({ name, legend, hint, options, selected }: {
    name: string, legend: string, hint: string, options: readonly string[], selected: string[],
}) => (
    <fieldset>
        <legend className="text-sm font-medium">{legend}</legend>
        <p className="mb-2 text-xs text-muted-foreground">{hint}</p>
        <div className="grid gap-2 sm:grid-cols-2">
            {options.map((option) => (
                <label key={option} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-accent">
                    <input type="checkbox" name={name} value={option} defaultChecked={selected.includes(option)} className="h-4 w-4 accent-[hsl(var(--primary))]" />
                    {option}
                </label>
            ))}
        </div>
    </fieldset>
);

const PreferencesForm = ({ careerAreas, regions, close }: { careerAreas: string[], regions: string[], close: () => void }) => {
    const [state, formAction] = useSaveForm(savePreferencesAction, close);
    return (
        <form action={formAction} className="space-y-5" noValidate>
            <FormMessage message={state.ok ? undefined : state.message} />
            <CheckboxGroup name="careerAreas" legend="Career interests" options={CAREER_AREAS} selected={careerAreas}
                hint="Jobs in these areas score higher in your matches." />
            <CheckboxGroup name="regions" legend="Where you want to work" options={REGIONS} selected={regions}
                hint="Jobs in these places score higher in your matches." />
            <FormButtons close={close} />
        </form>
    );
}

export const PreferencesEditor = ({ careerAreas, regions }: { careerAreas: string[], regions: string[] }) => (
    <EditDialog title="Career preferences" description="Only you see these. They help rank your job matches." triggerLabel="Edit career preferences">
        {(close) => <PreferencesForm careerAreas={careerAreas} regions={regions} close={close} />}
    </EditDialog>
);
