import type { Metadata } from "next";
import { redirect } from "next/navigation";
import NotFoundCard from "@/components/layout/NotFoundCard";
import { Lock } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import ChatHeader from "@/components/messaging/ChatHeader";
import MessageComposer from "@/components/messaging/MessageComposer";
import MessageThread from "@/components/messaging/MessageThread";
import { startConversationAction } from "@/lib/actions/messaging";
import { isCommunityRole } from "@/lib/constants";
import { fileUrl } from "@/lib/files";
import { parsePositiveInt } from "@/lib/forms";
import { canMessage } from "@/lib/messaging-rules";
import { getViewer } from "@/lib/viewer";
import { findDirectConversation } from "@/models/message.model";
import { getProfileBasics } from "@/models/profile.model";
import { findUserById } from "@/models/user.model";

export const metadata: Metadata = { title: "New message" };

// /messaging/new?to=<id>: opens the existing conversation, or a blank one that starts with your first message
export default async function NewMessagePage({ searchParams }: { searchParams: { to?: string } }) {
    const viewer = await getViewer();
    if (!isCommunityRole(viewer.role)) return <NotFoundCard />;
    const toId = parsePositiveInt(searchParams.to);
    const recipient = toId ? await findUserById(toId) : undefined;
    if (!recipient || recipient.id === viewer.id || !isCommunityRole(recipient.role) || recipient.status !== "active") return <NotFoundCard />;

    const existing = await findDirectConversation(viewer.id, recipient.id);
    if (existing) redirect(`/messaging/${existing}`);

    if (!(await canMessage(viewer, recipient))) {
        return (
            <EmptyState icon={Lock} title={`You cannot message ${recipient.firstName} yet`} className="m-auto">
                You can message your connections, your mentor or mentee, employers you applied to, and career services.
            </EmptyState>
        );
    }

    const basics = await getProfileBasics(recipient.id);
    return (
        <>
            <ChatHeader person={{ slug: recipient.slug, firstName: recipient.firstName, lastName: recipient.lastName, headline: basics.headline, photoUrl: fileUrl(basics.photoFileId) }} />
            <MessageThread messages={[]} emptyText={`Start your conversation with ${recipient.firstName}.`} />
            <MessageComposer action={startConversationAction.bind(null, recipient.id)} recipientName={recipient.firstName} />
        </>
    );
}
