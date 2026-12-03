import { getCurrentUser, requestMeta } from "@/lib/auth/session";
import { recordAudit } from "@/lib/audit";
import { csvResponse } from "@/lib/csv";
import { employmentCsv } from "@/lib/outcomes";
import { listVerifiedGraduates } from "@/models/outcomes.model";

export const dynamic = "force-dynamic";

export const GET = async () => {
    const user = await getCurrentUser();
    if (!user || (user.role !== "admin" && user.role !== "faculty") || user.status !== "active") {
        return new Response("Only career services and faculty can download outcome reports.", { status: 403 });
    }
    await recordAudit({ action: "outcomes_exported", actor: user, target: { type: "report", label: "Employment by batch and program (CSV)" }, ip: requestMeta().ip });
    return csvResponse(employmentCsv(await listVerifiedGraduates()), "skillbridge-employment");
}
