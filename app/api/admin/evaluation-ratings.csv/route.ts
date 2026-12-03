import { getCurrentUser, requestMeta } from "@/lib/auth/session";
import { recordAudit } from "@/lib/audit";
import { csvResponse, toCsv } from "@/lib/csv";
import { ratingRows } from "@/models/evaluation.model";

export const dynamic = "force-dynamic";

export const GET = async () => {
    const user = await getCurrentUser();
    if (!user || user.role !== "admin" || user.status !== "active") return new Response("Only career services can download the ratings.", { status: 403 });
    await recordAudit({ action: "evaluation_ratings_exported", actor: user, target: { type: "evaluation", label: "Evaluation ratings (CSV)" }, ip: requestMeta().ip });
    const rows = await ratingRows();
    return csvResponse(toCsv([
        ["Case", "Graduate", "Reviewer", "Job", "Relevant (1 yes, 0 no)", "In Skillbridge's top 5", "In the baseline's top 5", "Accessible jobs"],
        ...rows.map((r) => [r.caseId, r.graduate, r.reviewer, r.jobId, r.relevant, r.inSkillbridge, r.inBaseline, r.accessibleJobs]),
    ]), "skillbridge-evaluation-ratings");
}
