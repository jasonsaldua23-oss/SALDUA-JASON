import type { NextRequest } from "next/server";
import { getCurrentUser, requestMeta } from "@/lib/auth/session";
import { recordAudit } from "@/lib/audit";
import { csvResponse } from "@/lib/csv";
import { gapsCsv } from "@/lib/outcomes";
import { outcomePrograms } from "@/models/outcomes.model";

export const dynamic = "force-dynamic";

export const GET = async (request: NextRequest) => {
    const user = await getCurrentUser();
    if (!user || (user.role !== "admin" && user.role !== "faculty") || user.status !== "active") {
        return new Response("Only career services and faculty can download outcome reports.", { status: 403 });
    }
    const requested = request.nextUrl.searchParams.get("program");
    const program = (await outcomePrograms()).find((p) => p === requested);
    await recordAudit({ action: "outcomes_exported", actor: user, target: { type: "report", label: `Priority gaps: ${program ?? "all programs"} (CSV)` }, ip: requestMeta().ip });
    return csvResponse(await gapsCsv(program), "skillbridge-priority-gaps");
}
