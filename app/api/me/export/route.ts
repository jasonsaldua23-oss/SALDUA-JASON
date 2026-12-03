import { recordAudit } from "@/lib/audit";
import { getCurrentUser, requestMeta } from "@/lib/auth/session";
import { collectMyData } from "@/lib/my-data";

export const dynamic = "force-dynamic";

export const GET = async () => {
    const user = await getCurrentUser();
    if (!user) return new Response("Sign in first.", { status: 401 });
    await recordAudit({ action: "data_exported", actor: user, ip: requestMeta().ip });
    return new Response(JSON.stringify(await collectMyData(user), null, 2), {
        headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Content-Disposition": `attachment; filename="skillbridge-my-data-${new Date().toISOString().slice(0, 10)}.json"`,
            "Cache-Control": "no-store",
        },
    });
}
