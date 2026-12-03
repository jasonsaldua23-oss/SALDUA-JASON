import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { subscribe, type RealtimeEvent } from "@/lib/realtime";

export const dynamic = "force-dynamic";

// Server-Sent Events: each open page gets a live stream of "something changed" signals for its member
// (new message, new notification). The page then refreshes what it shows.
export const GET = async (request: NextRequest) => {
    const user = await getCurrentUser();
    if (!user) return new Response("Sign in first.", { status: 401 });

    const encoder = new TextEncoder();
    let cleanup = () => {};
    const stream = new ReadableStream({
        start(controller) {
            const send = (event: RealtimeEvent | { kind: "ready" }) => {
                try { controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`)); } catch { cleanup(); }
            };
            send({ kind: "ready" });
            const unsubscribe = subscribe(user.id, send);
            // a comment line every 25 s keeps proxies and browsers from closing an idle connection
            const keepAlive = setInterval(() => {
                try { controller.enqueue(encoder.encode(": keep-alive\n\n")); } catch { cleanup(); }
            }, 25_000);
            cleanup = () => {
                unsubscribe();
                clearInterval(keepAlive);
                try { controller.close(); } catch { /* already closed */ }
            };
            request.signal.addEventListener("abort", () => cleanup());
        },
        cancel() { cleanup(); },
    });

    return new Response(stream, {
        headers: {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
            Connection: "keep-alive",
            "X-Accel-Buffering": "no",
        },
    });
}
