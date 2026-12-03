import { describe, expect, it } from "vitest";
import { scalar } from "@/lib/db";
import { canMessage } from "@/lib/messaging-rules";
import { describeNotification } from "@/lib/notification-text";
import { notifyUser } from "@/lib/notify";
import { subscribe } from "@/lib/realtime";
import { sendRequest } from "@/models/connection.model";
import {
    countUnreadConversations, createConversation, findDirectConversation, listConversations, listMessages, markConversationRead, sendMessage,
} from "@/models/message.model";
import { countUnreadNotifications, listNotifications, markAllNotificationsRead } from "@/models/notification.model";
import { createAccount } from "@/lib/auth/service";
import { findUserById } from "@/models/user.model";
import { GOOD_PASSWORD, makeAlumni, uniqueEmail } from "./helpers";

const user = async (id: number) => (await findUserById(id))!;

describe("who may message whom", () => {
    it("allows connected alumni and career services, not strangers or unverified members", async () => {
        const a = await makeAlumni(), b = await makeAlumni(), stranger = await makeAlumni(), pending = await makeAlumni({ status: "pending" });
        const admin = await createAccount({ role: "admin", firstName: "Career", lastName: "Services", email: uniqueEmail("admin"), password: GOOD_PASSWORD, status: "active", emailVerified: true });
        await sendRequest(a, b);
        await sendRequest(b, a);

        expect(await canMessage(await user(a), await user(b))).toBe(true);
        expect(await canMessage(await user(a), await user(stranger))).toBe(false);
        expect(await canMessage(await user(stranger), await user(admin))).toBe(true);
        expect(await canMessage(await user(admin), await user(stranger))).toBe(true);
        expect(await canMessage(await user(pending), await user(admin))).toBe(false);
        expect(await canMessage(await user(a), await user(a))).toBe(false);
    });
});

describe("conversations", () => {
    it("finds the same one-to-one conversation from either side", async () => {
        const a = await makeAlumni(), b = await makeAlumni();
        const id = await createConversation(a, b);
        expect(await findDirectConversation(a, b)).toBe(id);
        expect(await findDirectConversation(b, a)).toBe(id);
    });

    it("counts unread messages until the conversation is opened", async () => {
        const a = await makeAlumni(), b = await makeAlumni();
        const id = await createConversation(a, b);
        await sendMessage(id, a, "Hi!");
        await sendMessage(id, a, "Are you free on Saturday?");

        expect(await countUnreadConversations(a)).toBe(0);           // your own messages are read
        expect(await countUnreadConversations(b)).toBe(1);
        expect((await listConversations(b))[0]).toMatchObject({ unread: 2, lastMessage: { body: "Are you free on Saturday?" } });
        await markConversationRead(id, b);
        expect(await countUnreadConversations(b)).toBe(0);
        expect((await listMessages(id)).map((message) => message.body)).toEqual(["Hi!", "Are you free on Saturday?"]);
    });

    it("leaves empty conversations out of the list", async () => {
        const a = await makeAlumni(), b = await makeAlumni();
        await createConversation(a, b);
        expect(await listConversations(a)).toEqual([]);
    });
});

describe("notifications", () => {
    it("pings the person's open pages and can be marked read", async () => {
        const owner = await makeAlumni({ firstName: "Pia", lastName: "Aquino" }), fan = await makeAlumni({ firstName: "Juan", lastName: "Cruz" });
        const events: string[] = [];
        const stop = subscribe(owner, (event) => events.push(event.kind));
        await notifyUser(owner, { type: "comment", actorId: fan, entityType: "post", entityId: 7 });
        stop();

        expect(events).toEqual(["notification"]);
        expect(await countUnreadNotifications(owner)).toBe(1);
        const [notification] = await listNotifications(owner);
        expect(describeNotification(notification)).toEqual({ text: "Juan Cruz commented on your post.", href: "/posts/7" });
        await markAllNotificationsRead(owner);
        expect(await countUnreadNotifications(owner)).toBe(0);
    });

    it("describes system notifications without a person", async () => {
        const owner = await makeAlumni();
        await notifyUser(owner, { type: "job_match", entityType: "job", entityId: 3, data: { title: "CNC Operator", score: 82 } });
        expect(describeNotification((await listNotifications(owner))[0])).toEqual({ text: "A new job matches your profile: CNC Operator (82% match).", href: "/jobs/3" });
        expect(await scalar<number | null>("SELECT actor_id FROM notifications WHERE user_id = $1", [owner])).toBeNull();
    });
});
