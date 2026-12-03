import type { Metadata } from "next";
import NotFoundCard from "@/components/layout/NotFoundCard";
import ChatHeader from "@/components/messaging/ChatHeader";
import { MarkConversationRead } from "@/components/messaging/MarkRead";
import MessageComposer from "@/components/messaging/MessageComposer";
import MessageThread from "@/components/messaging/MessageThread";
import { sendMessageAction } from "@/lib/actions/messaging";
import { isCommunityRole } from "@/lib/constants";
import { fileUrl } from "@/lib/files";
import { parsePositiveInt } from "@/lib/forms";
import { canMessage } from "@/lib/messaging-rules";
import { clockTime, dayLabel } from "@/lib/relative-time";
import { getViewer } from "@/lib/viewer";
import { isMember, lastReadAt, listMessages, otherMemberId } from "@/models/message.model";
import TypingIndicator from "@/components/messaging/TypingIndicator";
import { getProfileBasics } from "@/models/profile.model";
import { findUserById } from "@/models/user.model";

export const metadata: Metadata = { title: "Messages" };

export default async function ConversationPage({ params }: { params: { id: string } }) {
    const viewer = await getViewer();
    if (!isCommunityRole(viewer.role)) return <NotFoundCard />;
    const id = parsePositiveInt(params.id);
    if (!id || !(await isMember(id, viewer.id))) return <NotFoundCard />;
    const otherId = await otherMemberId(id, viewer.id);
    const other = await findUserById(otherId ?? 0);
    if (!other) return <NotFoundCard />;

    const [basics, raw, allowed] = await Promise.all([
        getProfileBasics(other.id),
        listMessages(id),
        canMessage(viewer, other),
    ]);
    const messages = raw.map((message) => ({
        id: message.id, body: message.body, mine: message.senderId === viewer.id, time: clockTime(message.createdAt), day: dayLabel(message.createdAt),
    }));
    const lastMessage = messages.at(-1);
    // "Seen" under your newest message when it is the last one, if both of you have read receipts on
    const receiptsOn = viewer.readReceipts && other.readReceipts;
    const newest = raw.at(-1);
    const theirRead = receiptsOn && newest && newest.senderId === viewer.id ? await lastReadAt(id, other.id) : null;
    const receipt = receiptsOn && newest && newest.senderId === viewer.id
        ? { messageId: newest.id, label: theirRead && theirRead >= newest.createdAt ? `Seen ${clockTime(theirRead)}` : "Sent" }
        : undefined;

    return (
        <>
            <ChatHeader person={{ slug: other.slug, firstName: other.firstName, lastName: other.lastName, headline: basics.headline, photoUrl: fileUrl(basics.photoFileId) }} />
            <MessageThread messages={messages} emptyText="No messages yet." receipt={receipt} />
            {receiptsOn && allowed && (
                <TypingIndicator conversationId={id} userId={other.id} name={other.firstName} lastMessageId={lastMessage && !lastMessage.mine ? lastMessage.id : undefined} />
            )}
            {allowed
                ? <MessageComposer action={sendMessageAction.bind(null, id)} recipientName={other.firstName} conversationId={id} />
                : <p className="border-t p-4 text-sm text-muted-foreground">You can no longer message {other.firstName}.</p>}
            <MarkConversationRead conversationId={id} lastMessageId={lastMessage && !lastMessage.mine ? lastMessage.id : undefined} />
        </>
    );
}
