"use client";
import Link from "next/link";
import { Check, MessageSquareText, UserPlus } from "lucide-react";
import ActionButton from "@/components/forms/ActionButton";
import { Button } from "@/components/ui/button";
import { connectAction, respondAction, withdrawAction } from "@/lib/actions/network";
import type { ConnectionState } from "@/models/connection.model";

// what you can do with another alumnus, depending on how you are linked
const ConnectButton = ({ targetId, connection, canConnect, size = "sm" }: {
    targetId: number,
    connection: ConnectionState,
    canConnect: boolean,
    size?: "sm" | "default",
}) => {
    switch (connection.state) {
        case "connected":
            return (
                <Button asChild size={size} variant="outline">
                    <Link href={`/messaging/new?to=${targetId}`}><MessageSquareText className="mr-1.5 h-4 w-4" aria-hidden="true" /> Message</Link>
                </Button>
            );
        case "sent":
            return (
                <ActionButton action={withdrawAction.bind(null, connection.id)} size={size} variant="outline" pendingText="Withdrawing…">
                    <Check className="mr-1.5 h-4 w-4" aria-hidden="true" /> Pending · Withdraw
                </ActionButton>
            );
        case "received":
            return (
                <div className="flex gap-2">
                    <ActionButton action={respondAction.bind(null, connection.id, true)} size={size} pendingText="Accepting…">Accept</ActionButton>
                    <ActionButton action={respondAction.bind(null, connection.id, false)} size={size} variant="ghost" pendingText="Ignoring…">Ignore</ActionButton>
                </div>
            );
        default:
            return (
                <ActionButton action={connectAction.bind(null, targetId)} size={size} variant="outline" className="border-primary text-primary"
                    disabled={!canConnect} title={canConnect ? undefined : "Available once career services verifies your account"} pendingText="Sending…">
                    <UserPlus className="mr-1.5 h-4 w-4" aria-hidden="true" /> Connect
                </ActionButton>
            );
    }
}

export default ConnectButton;
