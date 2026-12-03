import type { NextRequest } from "next/server";
import { currentSessionHash, getCurrentUser } from "@/lib/auth/session";
import { subscribe, subscriberCount, type RealtimeEvent } from "@/lib/realtime";
import { findSessionUser } from "@/models/session.model";

export const dynamic = "force-dynamic";
const MAX_STREAMS_PER_USER = 10;

// Server-Sent Events: each open page gets a live stream of "something changed" signals for its member
// (new message, new notification). The page then refreshes what it shows.
export const GET = async (request: NextRequest) => {
    const user = await getCurrentUser();
    const sessionHash = currentSessionHash();
    if (!user || !sessionHash) return new Response("Sign in first.", { status: 401 });
    if (subscriberCount(user.id) >= MAX_STREAMS_PER_USER) return new Response("Too many open connections.", { status: 429 });

    const encoder = new TextEncoder();
    let closed = false;
    let cleanup = () => {};
    const stream = new ReadableStream({
        start(controller) {
            const send = (event: RealtimeEvent | { kind: "ready" }) => {
                if (closed) return;
                try { controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`)); } catch { cleanup(); }
            };
            send({ kind: "ready" });
            const unsubscribe = subscribe(user.id, send);
            // a comment line every 25 s keeps proxies and browsers from closing an idle connection,
            // and closes the stream promptly if the session was revoked or the account suspended
            const keepAlive = setInterval(() => {
                void findSessionUser(sessionHash).then((row) => {
                    if (closed) return;
                    if (!row || row.status === "suspended") { cleanup(); return; }
                    try { controller.enqueue(encoder.encode(": keep-alive\n\n")); } catch { cleanup(); }
                }).catch(() => {});
            }, 25_000);
            cleanup = () => {
                if (closed) return;
                closed = true;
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
