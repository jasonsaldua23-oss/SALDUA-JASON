"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

// what the open chat listens for (components/messaging/TypingIndicator.tsx)
export const TYPING_EVENT = "skillbridge:typing";
export type TypingDetail = { conversationId: number, userId: number };

// Listens to /api/stream and refreshes the page's data when a message, a read receipt or a notification arrives,
// so chats, unread badges and lists update without reloading. "Typing" signals only go to the open chat and never
// refresh the page. EventSource reconnects by itself.
const LiveUpdates = () => {
    const router = useRouter();

    useEffect(() => {
        const source = new EventSource("/api/stream");
        let timer: ReturnType<typeof setTimeout> | undefined;
        source.onmessage = (event) => {
            const data = JSON.parse(event.data) as { kind: string } & Partial<TypingDetail>;
            if (data.kind === "ready") return;
            if (data.kind === "typing") {
                window.dispatchEvent(new CustomEvent<TypingDetail>(TYPING_EVENT, { detail: { conversationId: data.conversationId!, userId: data.userId! } }));
                return;
            }
            // several events in a burst cause one refresh
            clearTimeout(timer);
            timer = setTimeout(() => router.refresh(), 150);
        };
        return () => {
            clearTimeout(timer);
            source.close();
        };
    }, [router]);

    return null;
}

export default LiveUpdates;
