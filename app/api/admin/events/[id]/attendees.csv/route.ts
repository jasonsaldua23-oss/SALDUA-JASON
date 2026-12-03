import type { NextRequest } from "next/server";
import { recordAudit } from "@/lib/audit";
import { getCurrentUser, requestMeta } from "@/lib/auth/session";
import { ROLE_LABELS } from "@/lib/constants";
import { csvResponse, toCsv } from "@/lib/csv";
import { parsePositiveInt } from "@/lib/forms";
import { manilaToday } from "@/lib/time";
import { getEvent, listAttendees } from "@/models/campus.model";

export const dynamic = "force-dynamic";

export const GET = async (_request: NextRequest, { params }: { params: { id: string } }) => {
    const user = await getCurrentUser();
    if (!user || user.role !== "admin" || user.status !== "active") return new Response("Only career services can download attendee lists.", { status: 403 });
    const id = parsePositiveInt(params.id);
    const event = id ? await getEvent(id) : undefined;
    if (!event) return new Response("Not found", { status: 404 });
    await recordAudit({ action: "event_attendees_exported", actor: user, target: { type: "event", id: event.id, label: event.title }, ip: requestMeta().ip });
    const attendees = await listAttendees(event.id);
    return csvResponse(toCsv([
        ["Response", "First name", "Last name", "Email", "Account", "Degree program", "Batch", "Organization", "Answered on"],
        ...attendees.map((a) => [
            a.status === "going" ? "Going" : "Interested", a.firstName, a.lastName, a.email, ROLE_LABELS[a.role], a.program, a.gradYear, a.orgName, manilaToday(new Date(a.respondedAt)),
        ]),
    ]), `skillbridge-event-${event.id}-attendees`);
}
