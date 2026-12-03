// Months are stored as "YYYY-MM" (what <input type="month"> gives).
import { manilaToday } from "@/lib/personal";

export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export const currentMonth = (now = new Date()) => manilaToday(now).slice(0, 7);

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "2023-06" -> "Jun 2023"
export const formatMonth = (month: string) => {
    const [year, m] = month.split("-");
    return `${MONTH_NAMES[Number(m) - 1]} ${year}`;
}

const monthIndex = (month: string) => {
    const [year, m] = month.split("-").map(Number);
    return year * 12 + (m - 1);
}

// whole months from start to end, counting both ends ("2023-01" to "2023-03" is 3 months)
export const monthsBetween = (start: string, end: string) => Math.max(0, monthIndex(end) - monthIndex(start) + 1);

// "1 yr 3 mos", "8 mos", "2 yrs"
export const durationLabel = (start: string, end: string | null, now = new Date()) => {
    const total = monthsBetween(start, end ?? currentMonth(now));
    const years = Math.floor(total / 12), months = total % 12;
    const parts = [];
    if (years) parts.push(`${years} yr${years === 1 ? "" : "s"}`);
    if (months || !years) parts.push(`${months} mo${months === 1 ? "" : "s"}`);
    return parts.join(" ");
}

// "Jun 2023 – Present · 1 yr 5 mos"
export const periodLabel = (start: string, end: string | null, now = new Date()) =>
    `${formatMonth(start)} – ${end ? formatMonth(end) : "Present"} · ${durationLabel(start, end, now)}`;
