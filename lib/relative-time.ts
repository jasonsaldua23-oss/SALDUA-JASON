// "now", "5m", "3h", "2d", "3w", then a date: the short style used on posts and messages
export const timeAgo = (iso: string, now = new Date()) => {
    const then = new Date(iso);
    const seconds = Math.max(0, (now.getTime() - then.getTime()) / 1000);
    if (seconds < 60) return "now";
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
    if (seconds < 86_400) return `${Math.floor(seconds / 3600)}h`;
    if (seconds < 7 * 86_400) return `${Math.floor(seconds / 86_400)}d`;
    if (seconds < 5 * 7 * 86_400) return `${Math.floor(seconds / (7 * 86_400))}w`;
    const manilaYear = (date: Date) => date.toLocaleDateString("en-CA", { timeZone: "Asia/Manila" }).slice(0, 4);
    return then.toLocaleDateString("en-PH", { month: "short", day: "numeric", year: manilaYear(then) === manilaYear(now) ? undefined : "numeric", timeZone: "Asia/Manila" });
}

// "3:45 PM"
export const clockTime = (iso: string) =>
    new Date(iso).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });

// "Today", "Yesterday" or "Oct 21, 2026", in Philippine time
export const dayLabel = (iso: string, now = new Date()) => {
    const key = (date: Date) => date.toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
    const day = key(new Date(iso));
    if (day === key(now)) return "Today";
    if (day === key(new Date(now.getTime() - 86_400_000))) return "Yesterday";
    return new Date(iso).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "Asia/Manila" });
}

// full date and time, for tooltips and screen readers
export const fullDateTime = (iso: string) =>
    new Date(iso).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" });
