import type { NextRequest } from "next/server";
import { isPastSignUp } from "@/lib/auth/home";
import { getCurrentUser } from "@/lib/auth/session";
import { isCommunityRole } from "@/lib/constants";
import { readUpload } from "@/lib/files";

export const dynamic = "force-dynamic";

export const GET = async (_request: NextRequest, { params }: { params: { id: string } }) => {
    const user = await getCurrentUser();
    if (!user || !isPastSignUp(user)) return new Response("Sign in to see this image.", { status: 401 });
    if (!isCommunityRole(user.role)) return new Response("Forbidden", { status: 403 });

    const upload = await readUpload(params.id);
    if (!upload) return new Response("Not found", { status: 404 });

    return new Response(new Uint8Array(upload.bytes), {
        headers: {
            "Content-Type": upload.file.mime,
            "Content-Length": String(upload.bytes.length),
            "Cache-Control": "private, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff",
        },
    });
}
