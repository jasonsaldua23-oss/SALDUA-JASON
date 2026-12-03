import Link from "next/link";
import UserAvatar from "@/components/UserAvatar";
import { cn } from "@/lib/utils";

export type ConversationRow = {
    id: number,
    unread: number,
    other: { firstName: string, lastName: string, photoUrl: string | null },
    lastMessage: { body: string, createdAt: string, timeAgo: string, fromMe: boolean },
};

const ConversationList = ({ conversations, activeId }: { conversations: ConversationRow[], activeId?: number }) => {
    if (conversations.length === 0) {
        return <p className="px-4 py-6 text-sm text-muted-foreground">No messages yet. Message a connection from their profile or from People.</p>;
    }
    return (
        <ul aria-label="Conversations">
            {conversations.map((conversation) => {
                const { other, lastMessage, unread } = conversation;
                const name = `${other.firstName} ${other.lastName}`;
                return (
                    <li key={conversation.id}>
                        <Link href={`/messaging/${conversation.id}`} aria-current={conversation.id === activeId ? "page" : undefined}
                            className={cn("flex items-center gap-3 border-l-4 px-3 py-3 hover:bg-muted/60",
                                conversation.id === activeId ? "border-primary bg-secondary" : "border-transparent")}>
                            <UserAvatar firstName={other.firstName} lastName={other.lastName} photoUrl={other.photoUrl} className="h-12 w-12 text-sm" />
                            <span className="min-w-0 flex-1">
                                <span className="flex items-baseline justify-between gap-2">
                                    <span className={cn("truncate text-sm", unread ? "font-bold" : "font-semibold")}>{name}</span>
                                    <time dateTime={lastMessage.createdAt} className="shrink-0 text-xs text-muted-foreground">{lastMessage.timeAgo}</time>
                                </span>
                                <span className={cn("block truncate text-sm", unread ? "font-semibold text-foreground" : "text-muted-foreground")}>
                                    {lastMessage.fromMe ? "You: " : ""}{lastMessage.body}
                                </span>
                            </span>
                            {unread > 0 && (
                                <span className="tabular flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold text-primary-foreground">
                                    {unread}<span className="sr-only"> unread</span>
                                </span>
                            )}
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
}

export default ConversationList;
