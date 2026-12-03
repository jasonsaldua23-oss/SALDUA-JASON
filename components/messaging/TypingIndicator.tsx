"use client";
import { useEffect, useState } from "react";
import { TYPING_EVENT, type TypingDetail } from "@/components/realtime/LiveUpdates";

const SHOW_MS = 5000;

// "Pia is typing…" for a few seconds after each typing signal; a new message clears it
const TypingIndicator = ({ conversationId, userId, name, lastMessageId }: { conversationId: number, userId: number, name: string, lastMessageId?: number }) => {
    const [until, setUntil] = useState(0);
    const [now, setNow] = useState(0);

    useEffect(() => {
        const onTyping = (event: Event) => {
            const { detail } = event as CustomEvent<TypingDetail>;
            if (detail.conversationId === conversationId && detail.userId === userId) setUntil(Date.now() + SHOW_MS);
        };
        window.addEventListener(TYPING_EVENT, onTyping);
        return () => window.removeEventListener(TYPING_EVENT, onTyping);
    }, [conversationId, userId]);

    // their message arrived: they are no longer typing it
    useEffect(() => setUntil(0), [lastMessageId]);

    useEffect(() => {
        if (until <= Date.now()) return;
        setNow(Date.now());
        const timer = setTimeout(() => setNow(Date.now()), until - Date.now());
        return () => clearTimeout(timer);
    }, [until]);

    const typing = until > now;
    return (
        <p aria-live="polite" className="h-5 px-4 text-xs text-muted-foreground">
            {typing && <><span className="inline-flex gap-0.5 align-middle" aria-hidden="true">
                <span className="h-1 w-1 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.2s]" />
                <span className="h-1 w-1 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.1s]" />
                <span className="h-1 w-1 animate-bounce rounded-full bg-muted-foreground" />
            </span> {name} is typing…</>}
        </p>
    );
}

export default TypingIndicator;
