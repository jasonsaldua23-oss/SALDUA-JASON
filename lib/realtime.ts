// In-process message bus for live updates: actions publish, /api/stream forwards to the person's open pages.
// Skillbridge runs as one server process, so an EventEmitter is enough.
import { EventEmitter } from "events";

// typing: the other person is writing in a conversation (shown for a few seconds, never stored)
export type RealtimeEvent =
    | { kind: "message", conversationId: number }
    | { kind: "notification" }
    | { kind: "read", conversationId: number }
    | { kind: "typing", conversationId: number, userId: number }
    | { kind: "refresh" };   // something on the person's pages changed (e.g. a link preview became ready)

const globalForBus = globalThis as unknown as { realtimeBus?: EventEmitter };
const bus = (globalForBus.realtimeBus ??= (() => {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(0);   // one listener per open tab
    return emitter;
})());

export const publish = (userId: number, event: RealtimeEvent) => {
    bus.emit(`user:${userId}`, event);
}

export const subscriberCount = (userId: number) => bus.listenerCount(`user:${userId}`);

export const subscribe = (userId: number, listener: (event: RealtimeEvent) => void) => {
    bus.on(`user:${userId}`, listener);
    return () => { bus.off(`user:${userId}`, listener); };
}
