// Development plans, ported from the Skillbridge 2.0 proposal (skillbridge-v2/src/Planner.php).
//  - A plan turns a job's gaps into activities, each with a reviewed resource when career services has one. It never invents courses.
//  - Study activities run one after another at the person's weekly hours. Skipped ones take no time.
//  - Experience builds in parallel while working or interning, so its target is simply the years still needed.
//  - A skill already held at a lower level needs only part of the course (Basic toward Working is half-way there).
import type { MatchItem } from "@/lib/matching";

export const DEFAULT_WEEKLY_HOURS = 6;
export const DEFAULT_RESOURCE_HOURS = 24;     // when no reviewed resource gives a length

export const PLAN_STATUSES = { todo: "To do", doing: "Doing", done: "Done", skipped: "Skip for now" } as const;
export type PlanStatus = keyof typeof PLAN_STATUSES;

export type PlanItemKind = "skill" | "credential" | "experience";
export type ResourceLike = { id: number, hours: number | null };

// share of a full course still needed
export const effortShare = (item: { kind: PlanItemKind, have: number, need: number }) =>
    item.kind !== "skill" || !item.have || !item.need ? 1 : Math.max(0.25, (item.need - item.have) / item.need);

// the plan rows for a job's gaps, most important first (the match already orders them)
export const itemsFromGaps = (gaps: MatchItem[], resourceFor: (gap: MatchItem) => ResourceLike | undefined) =>
    gaps.filter((gap) => gap.kind !== "preference").map((gap, position) => {
        const kind = gap.kind as PlanItemKind;
        const resource = resourceFor(gap);
        const experience = kind === "experience";
        return {
            position, kind, label: gap.label, tag: gap.tag, have: gap.have, need: gap.need,
            refId: gap.refId, careerArea: experience ? gap.key.slice("experience:".length) : null,
            resourceId: resource?.id ?? null,
            hours: experience ? null : Math.ceil((resource?.hours ?? DEFAULT_RESOURCE_HOURS) * effortShare({ kind, have: gap.have, need: gap.need })),
            weeks: experience ? Math.max(4, Math.ceil(Math.max(0, gap.need - gap.have) * 52)) : 1,
        };
    });

const addWeeks = (date: string, weeks: number) => {
    const d = new Date(`${date}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + weeks * 7);
    return d.toISOString().slice(0, 10);
}

// target dates for the items in order, from the plan's start
export const schedule = <T extends { kind: PlanItemKind, hours: number | null, weeks: number, status: PlanStatus }>(
    items: T[], startedOn: string, weeklyHours: number,
) => {
    const perWeek = Math.max(1, weeklyHours);
    let elapsed = 0;
    return items.map((item) => {
        if (item.kind === "experience") {
            return { ...item, studyWeeks: item.weeks, parallel: true, due: item.status === "skipped" ? null : addWeeks(startedOn, item.weeks) };
        }
        const studyWeeks = Math.max(1, Math.ceil((item.hours ?? DEFAULT_RESOURCE_HOURS) / perWeek));
        if (item.status !== "skipped") elapsed += studyWeeks;
        return { ...item, studyWeeks, parallel: false, due: item.status === "skipped" ? null : addWeeks(startedOn, elapsed) };
    });
}

export const planProgress = (items: { status: PlanStatus }[]) => {
    const counted = items.filter((item) => item.status !== "skipped");
    const done = counted.filter((item) => item.status === "done").length;
    return { done, total: counted.length, percent: counted.length ? Math.round((done / counted.length) * 100) : 100 };
}
