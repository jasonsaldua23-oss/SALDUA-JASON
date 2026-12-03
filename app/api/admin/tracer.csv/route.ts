import { getCurrentUser, requestMeta } from "@/lib/auth/session";
import { recordAudit } from "@/lib/audit";
import { summaryCsv, type TracerAnswers } from "@/lib/tracer";
import { nowIso } from "@/lib/time";
import { listTracerResponses } from "@/models/campus.model";

export const dynamic = "force-dynamic";

export const GET = async () => {
    const user = await getCurrentUser();
    if (!user || (user.role !== "admin" && user.role !== "faculty") || user.status !== "active") {
        return new Response("Only career services and faculty can download tracer results.", { status: 403 });
    }

    const groups = new Map<string, { gradYear: number, program: string, responses: TracerAnswers[] }>();
    for (const row of await listTracerResponses()) {
        const key = `${row.gradYear}|${row.program}`;
        if (!groups.has(key)) groups.set(key, { gradYear: row.gradYear, program: row.program, responses: [] });
        groups.get(key)!.responses.push(row.answers);
    }
    const sorted = Array.from(groups.values()).sort((a, b) => b.gradYear - a.gradYear || a.program.localeCompare(b.program));
    await recordAudit({ action: "tracer_exported", actor: user, target: { type: "tracer", label: "Tracer results (CSV)" }, ip: requestMeta().ip });

    return new Response("\ufeff" + summaryCsv(sorted), {
        headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": `attachment; filename="skillbridge-tracer-${nowIso().slice(0, 10)}.csv"`,
            "Cache-Control": "no-store",
        },
    });
}
