"use client";
import { useEffect } from "react";
import { markConversationReadAction, markNotificationsReadAction } from "@/lib/actions/messaging";

// marks the open conversation as read, again whenever a new message arrives in it
export const MarkConversationRead = ({ conversationId, lastMessageId }: { conversationId: number, lastMessageId?: number }) => {
    useEffect(() => {
        if (lastMessageId) markConversationReadAction(conversationId);
    }, [conversationId, lastMessageId]);
    return null;
}

// marks notifications as read after the page has shown which ones are new
export const MarkNotificationsRead = ({ newestId }: { newestId?: number }) => {
    useEffect(() => {
        if (newestId) markNotificationsReadAction();
    }, [newestId]);
    return null;
}
