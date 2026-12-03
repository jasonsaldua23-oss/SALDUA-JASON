// Calendar files (iCalendar, RFC 5545), so an event can be added to Google Calendar, Outlook or a phone's calendar.

// 2026-03-02T01:00:00.000Z -> 20260302T010000Z
const icsTime = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

// commas, semicolons and backslashes are escaped, and line breaks written as \n
export const icsText = (text: string) => text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

// lines longer than 75 bytes are folded onto continuation lines that start with a space (never inside a character)
export const foldLine = (line: string) => {
    const parts: string[] = [];
    let current = "", bytes = 0;
    for (const char of Array.from(line)) {
        const size = Buffer.byteLength(char, "utf8");
        const limit = parts.length === 0 ? 75 : 74;   // continuation lines lose a byte to the leading space
        if (bytes + size > limit) { parts.push(current); current = ""; bytes = 0; }
        current += char;
        bytes += size;
    }
    parts.push(current);
    return parts.join("\r\n ");
}

export type CalendarEvent = { id: number, title: string, description: string, startsAt: string, endsAt: string | null, location: string, linkUrl: string };

// one event; without an end it is given an hour
export const eventToIcs = (event: CalendarEvent, pageUrl: string, now = new Date()) => {
    const end = event.endsAt ?? new Date(new Date(event.startsAt).getTime() + 60 * 60_000).toISOString();
    const description = [event.description, event.linkUrl && `Details and registration: ${event.linkUrl}`, `On Skillbridge: ${pageUrl}`].filter(Boolean).join("\n\n");
    const lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Skillbridge//Events//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "BEGIN:VEVENT",
        `UID:skillbridge-event-${event.id}@skillbridge`,
        `DTSTAMP:${icsTime(now.toISOString())}`,
        `DTSTART:${icsTime(event.startsAt)}`,
        `DTEND:${icsTime(end)}`,
        `SUMMARY:${icsText(event.title)}`,
        `DESCRIPTION:${icsText(description)}`,
        `LOCATION:${icsText(event.location)}`,
        `URL:${event.linkUrl || pageUrl}`,
        "END:VEVENT",
        "END:VCALENDAR",
    ];
    return lines.map(foldLine).join("\r\n") + "\r\n";
}
