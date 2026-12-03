import { describe, expect, it } from "vitest";
import { publish, subscribe, type RealtimeEvent } from "@/lib/realtime";
import { countUnreadIn, createConversation, lastReadAt, markConversationRead, sendMessage } from "@/models/message.model";
import { findUserById, setReadReceipts } from "@/models/user.model";
import { makeAlumni } from "./helpers";

describe("read receipts and typing", () => {
    it("know what each member has read in a conversation", async () => {
        const pia = await makeAlumni(), juan = await makeAlumni();
        const id = await createConversation(pia, juan);
        await sendMessage(id, pia, "Hi Juan!");
        await sendMessage(id, pia, "Are you going to the job fair?");
        expect(await countUnreadIn(id, juan)).toBe(2);
        expect(await countUnreadIn(id, pia)).toBe(0);           // your own messages are never unread for you
        expect(await lastReadAt(id, juan)).toBeNull();

        await markConversationRead(id, juan);
        expect(await countUnreadIn(id, juan)).toBe(0);
        expect((await lastReadAt(id, juan))! >= new Date(Date.now() - 60_000).toISOString()).toBe(true);
    });

    it("can be turned off, and are on for everyone at first", async () => {
        const me = await makeAlumni();
        expect((await findUserById(me))!.readReceipts).toBe(true);
        await setReadReceipts(me, false);
        expect((await findUserById(me))!.readReceipts).toBe(false);
    });

    it("send typing and read signals only to the person they are for", () => {
        const seen: RealtimeEvent[] = [], others: RealtimeEvent[] = [];
        const stop = subscribe(101, (event) => seen.push(event));
        const stopOther = subscribe(102, (event) => others.push(event));
        publish(101, { kind: "typing", conversationId: 5, userId: 102 });
        publish(101, { kind: "read", conversationId: 5 });
        stop(); stopOther();
        publish(101, { kind: "read", conversationId: 5 });   // after unsubscribing: not delivered
        expect(seen).toEqual([{ kind: "typing", conversationId: 5, userId: 102 }, { kind: "read", conversationId: 5 }]);
        expect(others).toEqual([]);
    });
});
