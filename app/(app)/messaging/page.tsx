import type { Metadata } from "next";
import { MessageSquareText } from "lucide-react";
import EmptyState from "@/components/EmptyState";

export const metadata: Metadata = { title: "Messages" };

export default function MessagingPage() {
    return (
        <EmptyState icon={MessageSquareText} title="Choose a conversation" className="m-auto">
            Or start one from a connection&apos;s profile. Career services, your mentor and employers you applied to can also be messaged.
        </EmptyState>
    );
}
