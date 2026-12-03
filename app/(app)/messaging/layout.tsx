import { notFound } from "next/navigation";
import MessagingShell from "@/components/messaging/MessagingShell";
import { isCommunityRole } from "@/lib/constants";
import { fileUrl } from "@/lib/files";
import { timeAgo } from "@/lib/relative-time";
import { getViewer } from "@/lib/viewer";
import { listConversations } from "@/models/message.model";

// conversation list beside the open chat; on phones one or the other fills the screen
export default async function MessagingLayout({ children }: { children: React.ReactNode }) {
    const viewer = await getViewer();
    if (!isCommunityRole(viewer.role)) notFound();
    const conversations = (await listConversations(viewer.id)).map((conversation) => ({
        id: conversation.id,
        unread: conversation.unread,
        other: {
            firstName: conversation.other.firstName,
            lastName: conversation.other.lastName,
            photoUrl: fileUrl(conversation.other.photoFileId),
        },
        lastMessage: {
            body: conversation.lastMessage.body,
            createdAt: conversation.lastMessage.createdAt,
            timeAgo: timeAgo(conversation.lastMessage.createdAt),
            fromMe: conversation.lastMessage.senderId === viewer.id,
        },
    }));

    return <MessagingShell conversations={conversations}>{children}</MessagingShell>;
}
