import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { parsePositiveInt } from "@/lib/forms";
import { eventToIcs } from "@/lib/ics";
import { appUrl } from "@/lib/mail";
import { canSeeEvent, getEvent } from "@/models/campus.model";

export const dynamic = "force-dynamic";

export const GET = async (_request: NextRequest, { params }: { params: { id: string } }) => {
    const id = parsePositiveInt(params.id);
    if (!id) return new Response("Not found", { status: 404 });
    const [event, user] = await Promise.all([getEvent(id), getCurrentUser()]);
    if (!event || !canSeeEvent(event, user?.role ?? "guest") || user?.role === "reviewer") return new Response("Not found", { status: 404 });
    return new Response(eventToIcs(event, `${appUrl()}/events#event-${event.id}`), {
        headers: {
            "Content-Type": "text/calendar; charset=utf-8",
            "Content-Disposition": `attachment; filename="skillbridge-event-${event.id}.ics"`,
            "Cache-Control": "no-store",
        },
    });
}
