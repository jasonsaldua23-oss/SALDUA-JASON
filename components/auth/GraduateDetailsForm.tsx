"use client";
import { useEffect, useRef, useState } from "react";
import { useFormState } from "react-dom";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import SetupNotes from "@/components/auth/SetupNotes";
import FormField, { describedByFor } from "@/components/forms/FormField";
import FormMessage from "@/components/forms/FormMessage";
import SubmitButton from "@/components/forms/SubmitButton";
import { Button } from "@/components/ui/button";
import { submitDetailsAction } from "@/lib/actions/onboarding";
import { CAREER_AREAS, DEGREE_PROGRAMS, EXAMPLE_SCHOOL, REGIONS } from "@/lib/constants";
import type { FormState } from "@/lib/forms";
import { MAX_AGE, MIN_AGE, ageOn, hasJob, isCalendarDate, manilaToday } from "@/lib/personal";
import { cn } from "@/lib/utils";
import { MAX_CAREER_AREAS, checkSignUpStep, type SignUpStep } from "@/lib/validation/auth";

type Errors = Record<string, string[] | undefined>;
type Values = Record<string, string>;

// The three parts of the form: what each asks (shown until it is done), a line about why, and its fields in screen
// order (to focus the first problem).
const STEPS: { key: SignUpStep, title: string, asks: string, about: string, fields: string[] }[] = [
    {
        key: "personal", title: "About you", asks: "Name, date of birth, mobile number and where you live",
        about: "Use your name as it appears in your school records.",
        fields: ["firstName", "lastName", "birthDate", "mobile", "location"],
    },
    {
        key: "education", title: "Education", asks: "School, degree program, year and student ID",
        about: "Career services checks these against your school's records before verifying you.",
        fields: ["school", "program", "gradYear", "idNumber"],
    },
    {
        key: "work", title: "Work and goals", asks: "Your work now, the job you want, career areas and places",
        about: "Your answers decide which jobs Skillbridge shows you first.",
        fields: ["employmentStatus", "jobTitle", "employerName", "careerGoal", "careerAreas", "regions"],
    },
];

const STATUS_OPTIONS = [
    { value: "Employed, relevant field", label: "Employed, in work related to my degree", note: "Your job uses what you studied." },
    { value: "Employed, other field", label: "Employed, in another field", note: "Your job is outside your degree's field." },
    { value: "Self-employed", label: "Self-employed or freelance", note: "You run a business or take on clients." },
    { value: "Seeking employment", label: "Not working now, looking for work", note: "Skillbridge shows you jobs that fit." },
];

export type GraduateFormSaved = {
    text: Record<string, string>,     // firstName, lastName, birthDate, mobile, location, school, program, gradYear, idNumber, employmentStatus, ...
    careerAreas: string[],
    regions: string[],
};

// YYYY-MM-DD, a number of years before today (limits for the date picker)
const yearsAgo = (years: number) => {
    const [year, month, day] = manilaToday().split("-");
    return `${Number(year) - years}-${month}-${day}`;
}

// a finished part, in a line or two, so people can see what they gave before sending it
const summaryOf = (key: SignUpStep, values: Values) => {
    if (key === "personal") return [`${values.firstName} ${values.lastName}`.trim(), values.location];
    if (key === "education") return [[values.program, values.gradYear].filter(Boolean).join(", "), values.school];
    const now = hasJob(values.employmentStatus) ? `${values.jobTitle}, ${values.employerName}` : "Looking for work";
    return [now, values.careerGoal && `Aiming for ${values.careerGoal}`];
}

// The rail beside the form on wide screens: where you are, and what you gave in the parts you finished.
const PartsRail = ({ step, reached, values, onOpen }: { step: number, reached: number, values: Values, onOpen: (index: number) => void }) => (
    <ol aria-label="Sign-up progress" className="mt-10 hidden lg:block">
        {STEPS.map((part, index) => {
            const current = index === step;
            const done = index < reached && !current;
            const lines = done ? summaryOf(part.key, values).filter(Boolean) : [];
            return (
                <li key={part.key} aria-current={current ? "step" : undefined} className="relative flex gap-4 pb-9 last:pb-0">
                    {index < STEPS.length - 1 && (
                        <span aria-hidden="true" className={cn("absolute bottom-1 left-4 top-10 w-px -translate-x-1/2", index < reached ? "bg-primary" : "bg-border")} />
                    )}
                    <span aria-hidden="true" className={cn(
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-sm font-semibold tabular transition-colors",
                        done && "border-primary bg-primary text-primary-foreground",
                        current && "border-primary bg-card text-primary ring-4 ring-secondary",
                        !done && !current && "border-input bg-card text-muted-foreground",
                    )}>
                        {done ? <Check className="h-4 w-4" strokeWidth={3} /> : index + 1}
                    </span>
                    <div className="min-w-0 flex-1 pt-1">
                        <div className="flex items-baseline justify-between gap-3">
                            <p className={cn("text-[0.9375rem]", current ? "font-semibold" : "font-medium", !current && !done && "text-muted-foreground")}>
                                <span className="sr-only">Part {index + 1}: </span>{part.title}
                                {done && <span className="sr-only"> (done)</span>}
                            </p>
                            {done && (
                                <button type="button" onClick={() => onOpen(index)}
                                    className="rounded text-sm font-medium text-primary underline-offset-2 hover:underline">
                                    Change<span className="sr-only"> {part.title.toLowerCase()}</span>
                                </button>
                            )}
                        </div>
                        {lines.length ? (
                            <div className="mt-1 space-y-0.5 text-sm text-muted-foreground">
                                {lines.map((line) => <p key={line} className="line-clamp-2 break-words">{line}</p>)}
                            </div>
                        ) : (
                            <p className="mt-1 text-sm text-muted-foreground">{part.asks}</p>
                        )}
                    </div>
                </li>
            );
        })}
    </ol>
);

// the same progress on narrow screens, as three bars above the form
const PartsBar = ({ step }: { step: number }) => (
    <ol aria-label="Sign-up progress" className="mb-5 grid grid-cols-3 gap-2 lg:hidden">
        {STEPS.map(({ key, title }, index) => (
            <li key={key} aria-current={index === step ? "step" : undefined}>
                <div className={cn("h-1.5 rounded-full transition-colors", index <= step ? "bg-primary" : "bg-muted")} />
                <p className={cn("mt-1.5 text-xs font-medium", index === step ? "text-foreground" : "text-muted-foreground")}>
                    <span className="sr-only">Part {index + 1}: </span>{title}{index < step && <span className="sr-only"> (done)</span>}
                </p>
            </li>
        ))}
    </ol>
);

const errorLine = (name: string, errors?: string[]) =>
    errors?.length ? <p id={`${name}-error`} className="mt-2 text-xs font-medium text-destructive">{errors[0]}</p> : null;

// a round tick box inside a pill, for picking several from a list
const ChoicePills = ({ name, legend, hint, options, selected, onChange, errors, max }: {
    name: string, legend: string, hint: string, options: readonly string[], selected: string[],
    onChange: (next: string[]) => void, errors?: string[], max?: number,
}) => {
    const full = max !== undefined && selected.length >= max;
    return (
        <fieldset aria-describedby={describedByFor(name, errors, hint)}>
            <legend className="flex w-full items-baseline justify-between gap-4 text-sm font-medium">
                <span>{legend}</span>
                {max !== undefined && <span className="shrink-0 text-xs font-normal text-muted-foreground tabular">{selected.length} of {max} chosen</span>}
            </legend>
            <p id={`${name}-hint`} className="mt-1 text-xs text-muted-foreground">{hint}</p>
            <div className="mt-3 flex flex-wrap gap-2">
                {options.map((option, index) => {
                    const checked = selected.includes(option);
                    const blocked = !checked && full;
                    return (
                        <label key={option} className={cn(
                            "inline-flex cursor-pointer select-none items-center gap-2 rounded-full border bg-card py-1.5 pl-2 pr-3.5 text-sm transition-colors",
                            "hover:border-primary/40 hover:bg-accent has-[:checked]:border-primary has-[:checked]:bg-secondary has-[:checked]:text-secondary-foreground",
                            "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2",
                            blocked && "cursor-not-allowed opacity-50 hover:border-border hover:bg-card",
                        )}>
                            <span className="relative flex h-4 w-4 shrink-0">
                                <input type="checkbox" id={index === 0 ? name : undefined} name={name} value={option} checked={checked} disabled={blocked}
                                    onChange={(event) => onChange(event.target.checked ? [...selected, option] : selected.filter((item) => item !== option))}
                                    className="peer h-4 w-4 cursor-[inherit] appearance-none rounded-full border border-input bg-card checked:border-primary checked:bg-primary focus-visible:ring-0 focus-visible:ring-offset-0" />
                                <Check aria-hidden="true" strokeWidth={3.5}
                                    className="pointer-events-none absolute inset-0 m-auto h-2.5 w-2.5 text-primary-foreground opacity-0 peer-checked:opacity-100" />
                            </span>
                            {option}
                        </label>
                    );
                })}
            </div>
            {errorLine(name, errors)}
        </fieldset>
    );
}

// Everything a graduate must give before using Skillbridge, in three short parts. Each part is checked before the next
// one opens, and the server checks all of them again when the form is sent.
const GraduateDetailsForm = ({ saved, resubmit = false, heading, notice }: {
    saved: GraduateFormSaved, resubmit?: boolean, heading: React.ReactNode, notice?: React.ReactNode,
}) => {
    const [state, formAction] = useFormState(submitDetailsAction, {} as FormState);
    const [step, setStep] = useState(0);
    // the furthest part opened; parts before it were complete when left. Details sent before are all complete.
    const [reached, setReached] = useState(resubmit ? STEPS.length : 0);
    const [values, setValues] = useState<Values>(saved.text);
    const [careerAreas, setCareerAreas] = useState(saved.careerAreas);
    const [regions, setRegions] = useState(saved.regions);
    const [errors, setErrors] = useState<Errors>({});
    const headingRef = useRef<HTMLHeadingElement>(null);
    const moved = useRef(false);
    const last = STEPS.length - 1;

    const focusFirstError = (found: Errors, index: number) => {
        const field = STEPS[index].fields.find((name) => found[name]?.length);
        if (field) requestAnimationFrame(() => document.getElementById(field)?.focus());
    }

    // problems found by the server: show them and open the first part that has one
    useEffect(() => {
        if (!state.errors) return;
        setErrors(state.errors);
        const first = STEPS.findIndex(({ fields }) => fields.some((name) => state.errors?.[name]?.length));
        if (first >= 0) {
            setStep(first);
            focusFirstError(state.errors, first);
        }
    }, [state]);

    // a new part: start at its heading, so screen readers announce it
    useEffect(() => {
        if (!moved.current) return;
        headingRef.current?.focus();
        headingRef.current?.scrollIntoView({ block: "nearest" });
    }, [step]);

    const set = (name: string) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const value = event.target.value;
        setValues((current) => ({ ...current, [name]: value }));
        if (errors[name]) setErrors((current) => ({ ...current, [name]: undefined }));
    }
    const setList = (name: "careerAreas" | "regions", update: (next: string[]) => void) => (next: string[]) => {
        update(next);
        if (errors[name]) setErrors((current) => ({ ...current, [name]: undefined }));
    }

    // checks one part with the same rules as the server; true when it is complete
    const checkStep = (index: number) => {
        const result = checkSignUpStep(STEPS[index].key, { ...values, careerAreas, regions });
        const cleared = Object.fromEntries(STEPS[index].fields.map((name) => [name, undefined]));
        setErrors((current) => ({ ...current, ...cleared, ...(result.ok ? {} : result.errors) }));
        if (!result.ok) focusFirstError(result.errors, index);
        return result.ok;
    }

    const goTo = (index: number) => {
        moved.current = true;
        setStep(index);
        setReached((current) => Math.max(current, index));
    }
    const next = () => { if (checkStep(step)) goTo(step + 1); };
    // from the rail: going back is free; going forward checks every part on the way, and stops at the first one with a problem
    const open = (target: number) => {
        for (let index = step; index < target; index++) {
            if (!checkStep(index)) {
                if (index !== step) goTo(index);
                return;
            }
        }
        goTo(target);
    }

    const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
        // Enter in an earlier part moves on instead of sending; the last part is checked before it is sent
        if (step < last) { event.preventDefault(); next(); return; }
        if (!checkStep(last)) event.preventDefault();
    }
    // the earlier parts have no send button, so the browser ignores Enter there: make it mean Continue
    const onKeyDown = (event: React.KeyboardEvent<HTMLFormElement>) => {
        const target = event.target as HTMLElement;
        if (event.key !== "Enter" || step === last || target.tagName !== "INPUT") return;
        if (["checkbox", "radio"].includes((target as HTMLInputElement).type)) return;
        event.preventDefault();
        next();
    }

    const e = errors;
    const age = isCalendarDate(values.birthDate ?? "") ? ageOn(values.birthDate) : null;
    const ageHint = age !== null && age >= MIN_AGE && age <= MAX_AGE ? `You are ${age} years old.` : `You need to be at least ${MIN_AGE} to join.`;
    const working = hasJob(values.employmentStatus ?? "");
    const selfEmployed = values.employmentStatus === "Self-employed";
    const field = (name: string) => ({ id: name, name, value: values[name] ?? "", onChange: set(name), errors: e[name], required: true });
    const part = STEPS[step];

    return (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[17.5rem_minmax(0,1fr)] lg:gap-x-16">
            <div className="lg:sticky lg:top-8 lg:self-start">
                {heading}
                <PartsRail step={step} reached={reached} values={values} onOpen={open} />
                <SetupNotes role="alumni" className="mt-10 hidden border-t pt-6 lg:block" />
            </div>

            <div className="min-w-0">
                <PartsBar step={step} />
                {notice}
                <form action={formAction} onSubmit={onSubmit} onKeyDown={onKeyDown} noValidate
                    className="rounded-2xl border bg-card shadow-[0_1px_2px_rgba(20,32,27,0.04)]">
                    <div className="p-5 sm:p-8">
                        <div className="mb-6">
                            <h2 ref={headingRef} tabIndex={-1} className="scroll-mt-6 text-xl font-semibold tracking-tight outline-none">
                                <span className="sr-only">Part {step + 1} of {STEPS.length}: </span>{part.title}
                            </h2>
                            <p className="mt-1 text-sm text-muted-foreground">{part.about}</p>
                        </div>

                        {state.message && !state.ok && <FormMessage className="mb-6" message={state.message} />}

                        {/* every part stays in the form (hidden when not open), so one send carries all the answers */}
                        <section hidden={step !== 0} aria-label="About you" className="animate-in fade-in-0 duration-300">
                            <div className="grid gap-5 sm:grid-cols-2">
                                <FormField label="First name" autoComplete="given-name" {...field("firstName")} />
                                <FormField label="Last name" autoComplete="family-name" {...field("lastName")} />
                                <FormField label="Date of birth" type="date" autoComplete="bday" min={yearsAgo(MAX_AGE)} max={yearsAgo(MIN_AGE)}
                                    hint={ageHint} {...field("birthDate")} />
                                <FormField label="Mobile number" type="tel" inputMode="tel" autoComplete="tel" placeholder="0917 123 4567"
                                    hint="Only career services sees it, to reach you about your account and graduate tracer studies." {...field("mobile")} />
                                <FormField label="Where you live now" placeholder="City or municipality, and province (e.g. Malolos, Bulacan)"
                                    autoComplete="address-level2" className="sm:col-span-2" {...field("location")} />
                            </div>
                        </section>

                        <section hidden={step !== 1} aria-label="Education" className="animate-in fade-in-0 duration-300">
                            <div className="grid gap-5 sm:grid-cols-2">
                                <FormField label="School you graduated from" placeholder={`e.g. ${EXAMPLE_SCHOOL}`} autoComplete="organization"
                                    className="sm:col-span-2" {...field("school")} />
                                <FormField label="Degree program (course)" list="degree-programs" placeholder="e.g. BS Nursing"
                                    hint="Pick from the list or type your own, with your major if you had one." className="sm:col-span-2" {...field("program")} />
                                <datalist id="degree-programs">
                                    {DEGREE_PROGRAMS.map((program) => <option key={program} value={program} />)}
                                </datalist>
                                <FormField label="Year you graduated" type="number" inputMode="numeric" placeholder="e.g. 2023" {...field("gradYear")} />
                                <FormField label="Student ID number you had" placeholder="As printed on your school ID" {...field("idNumber")} />
                            </div>
                        </section>

                        <section hidden={step !== 2} aria-label="Work and goals" className="animate-in fade-in-0 duration-300">
                            <div className="space-y-5">
                                <fieldset aria-describedby={describedByFor("employmentStatus", e.employmentStatus)}>
                                    <legend className="text-sm font-medium">Are you working now?</legend>
                                    <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                                        {STATUS_OPTIONS.map((option, index) => (
                                            <label key={option.value} className={cn(
                                                "flex cursor-pointer gap-3 rounded-xl border bg-card p-3.5 transition-colors hover:bg-accent",
                                                "has-[:checked]:border-primary has-[:checked]:bg-secondary/60",
                                                "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2",
                                            )}>
                                                <input type="radio" id={index === 0 ? "employmentStatus" : undefined} name="employmentStatus" value={option.value}
                                                    checked={values.employmentStatus === option.value} onChange={set("employmentStatus")}
                                                    className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer appearance-none rounded-full border border-input bg-card transition-[border-width] checked:border-[5px] checked:border-primary focus-visible:ring-0 focus-visible:ring-offset-0" />
                                                <span className="min-w-0">
                                                    <span className="block text-sm font-medium">{option.label}</span>
                                                    <span className="mt-0.5 block text-xs text-muted-foreground">{option.note}</span>
                                                </span>
                                            </label>
                                        ))}
                                    </div>
                                    {errorLine("employmentStatus", e.employmentStatus)}
                                </fieldset>

                                {working && (
                                    <div className="grid gap-5 sm:grid-cols-2">
                                        <FormField label={selfEmployed ? "Work you do" : "Job title"} placeholder={selfEmployed ? "e.g. Graphic designer" : "e.g. Staff Nurse"}
                                            autoComplete="organization-title" {...field("jobTitle")} />
                                        <FormField label={selfEmployed ? "Business name" : "Employer"} placeholder={selfEmployed ? "Or type Freelance" : "Company or agency"}
                                            autoComplete="organization" {...field("employerName")} />
                                    </div>
                                )}
                            </div>

                            <div className="mt-8 space-y-7 border-t pt-7">
                                <FormField label="Job you are aiming for" placeholder="e.g. Staff Nurse, Junior Accountant, IT Support"
                                    hint="Your preferred career path: the role you want next." className="sm:max-w-md" {...field("careerGoal")} />

                                <ChoicePills name="careerAreas" legend="Career areas you want to work in" options={CAREER_AREAS} selected={careerAreas}
                                    max={MAX_CAREER_AREAS} errors={e.careerAreas} onChange={setList("careerAreas", setCareerAreas)}
                                    hint={`Choose 1 to ${MAX_CAREER_AREAS}. Jobs in these areas rank higher in your matches.`} />

                                <ChoicePills name="regions" legend="Where you want to work" options={REGIONS} selected={regions}
                                    errors={e.regions} onChange={setList("regions", setRegions)}
                                    hint="Choose at least one. Jobs in these places rank higher in your matches." />
                            </div>
                        </section>
                    </div>

                    <div className="flex items-center gap-3 border-t px-5 py-4 sm:px-8">
                        {step > 0 && (
                            <Button type="button" variant="ghost" className="-ml-3" onClick={() => goTo(step - 1)}>
                                <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden="true" />Back
                            </Button>
                        )}
                        <p aria-hidden="true" className="ml-auto hidden text-sm text-muted-foreground tabular sm:block">Part {step + 1} of {STEPS.length}</p>
                        {step < last ? (
                            <Button type="button" className="ml-auto sm:ml-0" onClick={next}>
                                Continue<ArrowRight className="ml-1.5 h-4 w-4" aria-hidden="true" />
                            </Button>
                        ) : (
                            <SubmitButton className="ml-auto sm:ml-0" pendingText="Sending…">{resubmit ? "Send my details again" : "Finish signing up"}</SubmitButton>
                        )}
                    </div>
                </form>
                <SetupNotes role="alumni" className="mt-6 lg:hidden" />
            </div>
        </div>
    );
}

export default GraduateDetailsForm;
