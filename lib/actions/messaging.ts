"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fieldErrors, type FormState } from "@/lib/forms";
import { getCurrentUser } from "@/lib/auth/session";
import { canMessage } from "@/lib/messaging-rules";
import { publish } from "@/lib/realtime";
import {
    countUnreadConversations, countUnreadIn, createConversation, findDirectConversation, isMember, markConversationRead, otherMemberId, sendMessage,
} from "@/models/message.model";
import { markAllNotificationsRead } from "@/models/notification.model";
import { findUserById, setReadReceipts } from "@/models/user.model";
import { isCommunityRole } from "@/lib/constants";
import { homePathFor, isPastSignUp } from "@/lib/auth/home";

const MESSAGE_MAX = 2000;
const messageSchema = z.object({
    body: z.string().trim().min(1, "Write a message first.").max(MESSAGE_MAX, `Use at most ${MESSAGE_MAX.toLocaleString("en")} characters.`),
});

const signedIn = async () => {
    const user = await getCurrentUser();
    if (!user) redirect("/login");
    if (!isPastSignUp(user) || !isCommunityRole(user.role)) redirect(homePathFor(user));
    return user;
}

const deliver = async (conversationId: number, senderId: number, recipientId: number, body: string) => {
    await sendMessage(conversationId, senderId, body);
    publish(recipientId, { kind: "message", conversationId });
    publish(senderId, { kind: "message", conversationId });
}

export const sendMessageAction = async (conversationId: number, _state: FormState, formData: FormData): Promise<FormState> => {
    const user = await signedIn();
    const member = await isMember(conversationId, user.id);
    const otherId = member ? await otherMemberId(conversationId, user.id) : undefined;
    const recipient = otherId ? await findUserById(otherId) : undefined;
    if (!recipient) return { message: "This conversation is not available." };
    if (!(await canMessage(user, recipient))) return { message: `You can no longer message ${recipient.firstName}.` };

    const parsed = messageSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error) };
    await deliver(conversationId, user.id, recipient.id, parsed.data.body);
    revalidatePath("/messaging", "layout");
    return { ok: true };
}

export const startConversationAction = async (recipientId: number, _state: FormState, formData: FormData): Promise<FormState> => {
    const user = await signedIn();
    const recipient = await findUserById(recipientId);
    if (!recipient || !(await canMessage(user, recipient))) return { message: "You cannot message this person." };
    const parsed = messageSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error) };

    const conversationId = (await findDirectConversation(user.id, recipient.id)) ?? (await createConversation(user.id, recipient.id));
    await deliver(conversationId, user.id, recipient.id, parsed.data.body);
    revalidatePath("/messaging", "layout");
    redirect(`/messaging/${conversationId}`);
}

export const markConversationReadAction = async (conversationId: number) => {
    const user = await signedIn();
    if (!(await isMember(conversationId, user.id)) || (await countUnreadIn(conversationId, user.id)) === 0) return;
    const before = await countUnreadConversations(user.id);
    await markConversationRead(conversationId, user.id);
    const other = await otherMemberId(conversationId, user.id);
    if (other && user.readReceipts) {
        const recipient = await findUserById(other);
        if (recipient?.readReceipts) publish(other, { kind: "read", conversationId });
    }
    if ((await countUnreadConversations(user.id)) !== before) revalidatePath("/", "layout");
}

const lastTyping = new Map<string, number>();
const TYPING_EVERY_MS = 2500;

export const typingAction = async (conversationId: number) => {
    const user = await signedIn();
    if (!user.readReceipts) return;
    const key = `${user.id}:${conversationId}`;
    const now = Date.now();
    if (now - (lastTyping.get(key) ?? 0) < TYPING_EVERY_MS) return;
    lastTyping.set(key, now);
    if (lastTyping.size > 5000) lastTyping.clear();
    const member = await isMember(conversationId, user.id);
    const otherId = member ? await otherMemberId(conversationId, user.id) : undefined;
    const recipient = otherId ? await findUserById(otherId) : undefined;
    if (!recipient || !recipient.readReceipts || !(await canMessage(user, recipient))) return;
    publish(recipient.id, { kind: "typing", conversationId, userId: user.id });
}

export const setReadReceiptsAction = async (on: boolean, _state: FormState): Promise<FormState> => {
    const user = await signedIn();
    await setReadReceipts(user.id, !!on);
    revalidatePath("/", "layout");
    return { ok: true, message: on ? "Others can see when you have read their messages and when you are typing." : "Read receipts and typing are off, both ways." };
}

export const markNotificationsReadAction = async () => {
    const user = await signedIn();
    await markAllNotificationsRead(user.id);
    revalidatePath("/", "layout");
}
