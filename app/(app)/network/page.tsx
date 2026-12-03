import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageSquareText, Users } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import ActionButton from "@/components/forms/ActionButton";
import ConnectButton from "@/components/network/ConnectButton";
import PersonCard from "@/components/network/PersonCard";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { removeConnectionAction, respondAction, withdrawAction } from "@/lib/actions/network";
import { isCommunityRole } from "@/lib/constants";
import { timeAgo } from "@/lib/relative-time";
import { getViewer } from "@/lib/viewer";
import { listConnections, listIncomingRequests, listOutgoingRequests, suggestPeople } from "@/models/connection.model";

export const metadata: Metadata = { title: "People" };

const Section = ({ title, count, children, action }: { title: string, count?: number, children: React.ReactNode, action?: React.ReactNode }) => (
    <section aria-label={title} className="rounded-2xl border bg-card p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">{title}{count !== undefined && <span className="ml-2 text-sm font-normal text-muted-foreground tabular">{count}</span>}</h2>
            {action}
        </div>
        {children}
    </section>
);

export default async function NetworkPage() {
    const viewer = await getViewer();
    if (!isCommunityRole(viewer.role)) notFound();

    if (viewer.role !== "alumni") {
        return (
            <Card className="mx-auto max-w-2xl">
                <h1 className="sr-only">People</h1>
                <EmptyState icon={Users} title="Connections are between alumni"
                    action={<Button asChild><Link href="/alumni">Browse the alumni directory</Link></Button>}>
                    {viewer.role === "employer"
                        ? "As an employer you can message the alumni who apply to your jobs."
                        : "You can browse every verified alumnus in the directory."}
                </EmptyState>
            </Card>
        );
    }

    const [incoming, outgoing, connections, suggestions] = await Promise.all([
        listIncomingRequests(viewer.id),
        listOutgoingRequests(viewer.id),
        listConnections(viewer.id),
        suggestPeople(viewer.id),
    ]);
    const canConnect = viewer.status === "active";

    return (
        <div className="mx-auto max-w-4xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h1 className="page-title">People</h1>
                    <p className="text-sm text-muted-foreground">Graduates you know, and graduates worth knowing.</p>
                </div>
                <Button asChild variant="outline"><Link href="/alumni">Graduate directory</Link></Button>
            </div>

            {incoming.length > 0 && (
                <Section title="Connection requests" count={incoming.length}>
                    <ul className="divide-y">
                        {incoming.map((person) => (
                            <li key={person.connectionId}>
                                <PersonCard person={person} detail={`Sent ${timeAgo(person.sentAt)}`} actions={<>
                                    <ActionButton action={respondAction.bind(null, person.connectionId, false)} size="sm" variant="ghost">Ignore</ActionButton>
                                    <ActionButton action={respondAction.bind(null, person.connectionId, true)} size="sm" disabled={!canConnect}>Accept</ActionButton>
                                </>} />
                            </li>
                        ))}
                    </ul>
                </Section>
            )}

            <Section title="Suggested for you">
                {suggestions.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No suggestions right now. Add your skills and career interests to get better ones.</p>
                ) : (
                    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {suggestions.map((person) => (
                            <li key={person.id} className="flex">
                                <PersonCard person={person} layout="tile" reasons={person.reasons} className="w-full"
                                    actions={<ConnectButton targetId={person.id} connection={{ state: "none" }} canConnect={canConnect} />} />
                            </li>
                        ))}
                    </ul>
                )}
            </Section>

            {outgoing.length > 0 && (
                <Section title="Requests you sent" count={outgoing.length}>
                    <ul className="divide-y">
                        {outgoing.map((person) => (
                            <li key={person.connectionId}>
                                <PersonCard person={person} detail={`Sent ${timeAgo(person.sentAt)}`}
                                    actions={<ActionButton action={withdrawAction.bind(null, person.connectionId)} size="sm" variant="outline">Withdraw</ActionButton>} />
                            </li>
                        ))}
                    </ul>
                </Section>
            )}

            <Section title="Connections" count={connections.length}>
                {connections.length === 0 ? (
                    <p className="text-sm text-muted-foreground">You have no connections yet. Start with people from your batch and program.</p>
                ) : (
                    <ul className="divide-y">
                        {connections.map((person) => (
                            <li key={person.id}>
                                <PersonCard person={person} detail={`Connected ${timeAgo(person.since)}`} actions={<>
                                    <Button asChild size="sm" variant="outline">
                                        <Link href={`/messaging/new?to=${person.id}`}><MessageSquareText className="mr-1.5 h-4 w-4" aria-hidden="true" />Message</Link>
                                    </Button>
                                    <ActionButton action={removeConnectionAction.bind(null, person.id)} size="sm" variant="ghost"
                                        aria-label={`Remove connection with ${person.firstName} ${person.lastName}`}>Remove</ActionButton>
                                </>} />
                            </li>
                        ))}
                    </ul>
                )}
            </Section>
        </div>
    );
}
