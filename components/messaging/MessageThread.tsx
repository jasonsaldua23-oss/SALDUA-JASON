"use client";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export type ThreadMessage = { id: number, body: string, mine: boolean, time: string, day: string };

// messages grouped by day, kept scrolled to the newest; new ones are announced to screen readers.
// receipt: "Seen 3:41 PM" or "Sent" under your newest message, when both people have read receipts on.
const MessageThread = ({ messages, emptyText, receipt }: { messages: ThreadMessage[], emptyText: string, receipt?: { messageId: number, label: string } }) => {
    const endRef = useRef<HTMLDivElement>(null);
    const lastId = messages.at(-1)?.id;

    useEffect(() => {
        endRef.current?.scrollIntoView({ block: "end" });
    }, [lastId]);

    if (messages.length === 0) return <p className="m-auto px-6 py-10 text-center text-sm text-muted-foreground">{emptyText}</p>;

    return (
        <div role="log" aria-live="polite" aria-label="Messages" className="flex-1 space-y-1 overflow-y-auto px-4 py-4">
            {messages.map((message, i) => (
                <div key={message.id}>
                    {message.day !== messages[i - 1]?.day && (
                        <p className="py-3 text-center text-xs font-medium text-muted-foreground">{message.day}</p>
                    )}
                    <div className={cn("flex", message.mine ? "justify-end" : "justify-start")}>
                        <div className={cn("max-w-[80%] rounded-2xl px-3.5 py-2 text-sm",
                            message.mine ? "rounded-br-sm bg-primary text-primary-foreground" : "rounded-bl-sm bg-muted")}>
                            <p className="whitespace-pre-line break-words">{message.body}</p>
                            <p className={cn("mt-0.5 text-right text-[11px]", message.mine ? "text-primary-foreground/90" : "text-muted-foreground")}>
                                <span className="sr-only">{message.mine ? "You, " : ""}</span>{message.time}
                            </p>
                        </div>
                    </div>
                    {receipt?.messageId === message.id && <p className="mt-0.5 text-right text-[11px] text-muted-foreground">{receipt.label}</p>}
                </div>
            ))}
            <div ref={endRef} />
        </div>
    );
}

export default MessageThread;
