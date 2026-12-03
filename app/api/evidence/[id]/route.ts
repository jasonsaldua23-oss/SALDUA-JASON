import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { readEvidenceFile } from "@/lib/evidence";
import { findEvidenceByFile } from "@/models/evidence.model";

export const dynamic = "force-dynamic";

export const GET = async (_request: NextRequest, { params }: { params: { id: string } }) => {
    const user = await getCurrentUser();
    if (!user) return new Response("Sign in to see this file.", { status: 401 });

    const evidence = await findEvidenceByFile(params.id);
    if (!evidence || (evidence.userId !== user.id && !(user.role === "admin" && user.status === "active"))) return new Response("Not found", { status: 404 });
    const bytes = readEvidenceFile(evidence.fileId, evidence.mime);
    if (!bytes) return new Response("Not found", { status: 404 });

    const pdf = evidence.mime === "application/pdf";
    return new Response(new Uint8Array(bytes), {
        headers: {
            "Content-Type": evidence.mime,
            "Content-Length": String(bytes.length),
            "Content-Disposition": `${pdf ? "attachment" : "inline"}; filename="proof-${evidence.certificationId}.${pdf ? "pdf" : evidence.mime.split("/")[1].replace("jpeg", "jpg")}"`,
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
        },
    });
}
