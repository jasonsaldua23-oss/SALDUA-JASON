"use client";
import FormField, { describedByFor, inputClass } from "@/components/forms/FormField";
import FormMessage from "@/components/forms/FormMessage";
import { useSaveForm } from "@/components/forms/useSaveForm";
import { removeSkillAction, saveSkillAction } from "@/lib/actions/profile";
import { SKILL_LEVEL_OPTIONS as LEVELS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { ISkill, IUserSkill } from "@/models/skill.model";
import DeleteButton from "./DeleteButton";
import EditDialog from "./EditDialog";
import FormButtons from "./FormButtons";

const LevelChoice = ({ selected, errors }: { selected?: number, errors?: string[] }) => (
    <fieldset aria-describedby={errors?.length ? "level-error" : undefined}>
        <legend className="mb-1.5 text-sm font-medium">Your level</legend>
        <div className="grid gap-2 sm:grid-cols-3">
            {LEVELS.map((level) => (
                <label key={level.value} className={cn(
                    "flex cursor-pointer flex-col gap-0.5 rounded-lg border p-3 text-sm transition-colors hover:bg-accent",
                    "has-[:checked]:border-primary has-[:checked]:bg-secondary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
                )}>
                    <input type="radio" name="level" value={level.value} defaultChecked={selected === level.value} className="sr-only" />
                    <span className="font-semibold">{level.label}</span>
                    <span className="text-xs text-muted-foreground">{level.description}</span>
                </label>
            ))}
        </div>
        {errors?.length ? <p id="level-error" className="mt-1.5 text-xs font-medium text-destructive">{errors[0]}</p> : null}
    </fieldset>
);

const SKILL_HINT = "Skills come from the list career services keeps, so employers' job requirements can be matched to them.";

// skills grouped by category, leaving out those already listed
const AddSkillForm = ({ catalogue, owned, close }: { catalogue: ISkill[], owned: number[], close: () => void }) => {
    const [state, formAction] = useSaveForm(saveSkillAction, close);
    const e = state.errors ?? {};
    const available = catalogue.filter((skill) => !owned.includes(skill.id));
    const categories = Array.from(new Set(available.map((skill) => skill.category)));

    return (
        <form action={formAction} className="space-y-4" noValidate>
            <FormMessage message={state.ok ? undefined : state.message} />
            <FormField id="skillId" label="Skill" errors={e.skillId} hint={SKILL_HINT}>
                <select id="skillId" name="skillId" defaultValue={state.values?.skillId ?? ""} className={inputClass}
                    aria-invalid={e.skillId ? true : undefined} aria-describedby={describedByFor("skillId", e.skillId, SKILL_HINT)}>
                    <option value="" disabled>Choose a skill…</option>
                    {categories.map((category) => (
                        <optgroup key={category} label={category}>
                            {available.filter((skill) => skill.category === category).map((skill) => <option key={skill.id} value={skill.id}>{skill.name}</option>)}
                        </optgroup>
                    ))}
                </select>
            </FormField>
            <LevelChoice selected={Number(state.values?.level) || undefined} errors={e.level} />
            <FormButtons close={close} saveLabel="Add skill" />
        </form>
    );
}

export const AddSkillEditor = ({ catalogue, owned }: { catalogue: ISkill[], owned: number[] }) => (
    <EditDialog title="Add a skill" triggerLabel="Add a skill" trigger="add">
        {(close) => <AddSkillForm catalogue={catalogue} owned={owned} close={close} />}
    </EditDialog>
);

const SkillLevelForm = ({ skill, close }: { skill: IUserSkill, close: () => void }) => {
    const [state, formAction] = useSaveForm(saveSkillAction, close);
    return (
        <div className="space-y-4">
            <form action={formAction} className="space-y-4" noValidate>
                <FormMessage message={state.ok ? undefined : state.message} />
                <input type="hidden" name="skillId" value={skill.id} />
                <LevelChoice selected={Number(state.values?.level) || skill.level} errors={state.errors?.level} />
                <FormButtons close={close} />
            </form>
            <div className="border-t pt-3">
                <DeleteButton action={removeSkillAction.bind(null, skill.id)} label="Remove this skill" onDeleted={close} />
            </div>
        </div>
    );
}

export const SkillLevelEditor = ({ skill }: { skill: IUserSkill }) => (
    <EditDialog title={skill.name} description="Change your level, or remove the skill." triggerLabel={`Edit ${skill.name}`}>
        {(close) => <SkillLevelForm skill={skill} close={close} />}
    </EditDialog>
);
