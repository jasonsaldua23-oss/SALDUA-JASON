"use client";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import ConversationList, { type ConversationRow } from "./ConversationList";

// Client shell so Next.js App Router client navigation updates the mobile list/chat visibility and desktop active row.
const MessagingShell = ({ conversations, children }: { conversations: ConversationRow[], children: React.ReactNode }) => {
    const pathname = usePathname();
    const activeId = Number(pathname.match(/^\/messaging\/(\d+)$/)?.[1]) || undefined;
    const showingList = pathname === "/messaging";

    return (
        <div className="grid overflow-hidden rounded-2xl border bg-card md:h-[calc(100dvh-12rem)] md:grid-cols-[19rem_1fr] lg:h-[calc(100dvh-10rem)]">
            <aside aria-label="All conversations" className={cn("overflow-y-auto md:border-r", !showingList && "hidden md:block")}>
                <h1 className="border-b px-4 py-3 text-lg font-semibold">Messages</h1>
                <ConversationList conversations={conversations} activeId={activeId} />
            </aside>
            <section aria-label="Conversation" className={cn("flex min-h-[70vh] min-w-0 flex-col md:min-h-0", showingList && "hidden md:flex")}>
                {children}
            </section>
        </div>
    );
}

export default MessagingShell;
