import { describe, expect, it } from "vitest";
import { eventToIcs, foldLine, icsText } from "@/lib/ics";
import { eventSchema } from "@/lib/validation/campus";
import { setSuspended } from "@/models/admin.model";
import { canSeeEvent, getEvent, listAttendees, listRsvpUserIds, myRsvps, rsvpCounts, saveEvent, setRsvp } from "@/models/campus.model";
import { makeAlumni } from "./helpers";

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const event = async (capacity: number | null = null) => {
    const author = await makeAlumni();
    return saveEvent(author, {
        title: "Graduate Job Fair", description: "Meet employers hiring graduates.", startsAt: inDays(5), endsAt: inDays(5.2),
        location: "Campus gymnasium", linkUrl: "", audience: "all", capacity,
    });
};

describe("event RSVPs", () => {
    it("records going or interested, changes it, and takes it back", async () => {
        const id = await event();
        const me = await makeAlumni();
        expect(await setRsvp(id, me, "interested")).toBe("saved");
        expect((await myRsvps(me, [id])).get(id)).toBe("interested");
        await setRsvp(id, me, "going");
        expect((await rsvpCounts([id])).get(id)).toEqual({ going: 1, interested: 0 });
        await setRsvp(id, me, null);
        expect((await myRsvps(me, [id])).has(id)).toBe(false);
        expect((await rsvpCounts([id])).get(id)).toEqual({ going: 0, interested: 0 });
    });

    it("stops new people going once the places are taken, but not people already going or just interested", async () => {
        const id = await event(1);
        const first = await makeAlumni(), second = await makeAlumni();
        expect((await getEvent(id))!.capacity).toBe(1);
        expect(await setRsvp(id, first, "going")).toBe("saved");
        expect(await setRsvp(id, second, "going")).toBe("full");
        expect(await setRsvp(id, second, "interested")).toBe("saved");
        expect(await setRsvp(id, first, "going")).toBe("saved");          // already going: unchanged
        await setRsvp(id, first, "interested");                             // frees the place
        expect(await setRsvp(id, second, "going")).toBe("saved");
    });

    it("lists who is coming (going first), leaves suspended accounts out of the counts, and knows whom to tell", async () => {
        const id = await event();
        const going = await makeAlumni({ firstName: "Zed" }), interested = await makeAlumni({ firstName: "Amy" }), suspended = await makeAlumni();
        await setRsvp(id, interested, "interested");
        await setRsvp(id, going, "going");
        await setRsvp(id, suspended, "going");
        await setSuspended(suspended, true);
        expect((await rsvpCounts([id])).get(id)).toEqual({ going: 1, interested: 1 });
        expect((await listAttendees(id)).map((a) => [a.firstName, a.status])).toEqual([["Zed", "going"], ["Amy", "interested"]]);
        expect(new Set(await listRsvpUserIds(id))).toEqual(new Set([going, interested, suspended]));
    });

    it("shows each audience its own events", () => {
        expect(canSeeEvent({ audience: "alumni" }, "alumni")).toBe(true);
        expect(canSeeEvent({ audience: "alumni" }, "employer")).toBe(false);
        expect(canSeeEvent({ audience: "alumni" }, "admin")).toBe(true);
        expect(canSeeEvent({ audience: "all" }, "guest")).toBe(true);
        expect(canSeeEvent({ audience: "employer" }, "guest")).toBe(false);
    });

    it("reads the number of places from the form", () => {
        const base = { title: "Job fair", description: "Meet 20 employers.", startsAt: "2030-03-02T09:00", endsAt: "", location: "Gym", audience: "all" };
        expect(eventSchema.parse({ ...base, capacity: "" }).capacity).toBeNull();
        expect(eventSchema.parse(base).capacity).toBeNull();
        expect(eventSchema.parse({ ...base, capacity: "150" }).capacity).toBe(150);
        expect(eventSchema.safeParse({ ...base, capacity: "0" }).success).toBe(false);
        expect(eventSchema.safeParse({ ...base, capacity: "2.5" }).success).toBe(false);
    });
});

describe("calendar files", () => {
    const fair = {
        id: 7, title: "Job Fair, Batch 2026; all programs", description: "Bring your résumé.\nFree entry.",
        startsAt: "2030-03-02T01:00:00.000Z", endsAt: null, location: "Gym", linkUrl: "",
    };

    it("writes a valid event with escaped text, a default one-hour length and UTC times", () => {
        const ics = eventToIcs(fair, "http://localhost:3000/events#event-7", new Date("2030-01-01T00:00:00Z"));
        expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
        expect(ics).toContain("DTSTART:20300302T010000Z\r\n");
        expect(ics).toContain("DTEND:20300302T020000Z\r\n");
        expect(ics).toContain("DTSTAMP:20300101T000000Z\r\n");
        expect(ics).toContain("SUMMARY:Job Fair\\, Batch 2026\\; all programs\r\n");
        expect(ics).toContain("UID:skillbridge-event-7@skillbridge\r\n");
        expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
        expect(icsText("a\\b")).toBe("a\\\\b");
    });

    it("folds long lines at 75 bytes without splitting a character", () => {
        const line = `DESCRIPTION:${"ñ".repeat(80)}`;
        const folded = foldLine(line);
        for (const part of folded.split("\r\n")) expect(Buffer.byteLength(part, "utf8")).toBeLessThanOrEqual(75);
        expect(folded.split("\r\n").map((part, i) => (i ? part.slice(1) : part)).join("")).toBe(line);
    });
});
