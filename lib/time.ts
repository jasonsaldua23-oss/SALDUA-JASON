// Timestamps are stored as ISO-8601 UTC text (same format as SQLite's strftime('%Y-%m-%dT%H:%M:%fZ')),
// so they compare correctly as strings.
import { isCalendarDate, manilaToday } from "@/lib/personal";

export { manilaToday };

export const nowIso = () => new Date().toISOString();

export const minutesFromNow = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

export const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

// Philippine time has no daylight saving: always UTC+8
const MANILA_OFFSET = "+08:00";

// a datetime-local value ("2026-11-07T09:30"), read as Philippine time, as ISO UTC; null if it is not a valid time
export const manilaInputToIso = (value: string) => {
    const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(value);
    if (!match) return null;
    const [, day, hourStr, minStr] = match;
    const hour = Number(hourStr), minute = Number(minStr);
    if (!isCalendarDate(day) || hour > 23 || minute > 59) return null;
    const date = new Date(`${value}:00${MANILA_OFFSET}`);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

// the other way, to fill a datetime-local input
export const isoToManilaInput = (iso: string) =>
    new Date(new Date(iso).getTime() + 8 * 3_600_000).toISOString().slice(0, 16);
