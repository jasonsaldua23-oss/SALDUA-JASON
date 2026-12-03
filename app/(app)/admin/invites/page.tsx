import type { Metadata } from "next";
import Link from "next/link";
import { MailPlus } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import InviteEmployerForm from "@/components/admin/InviteEmployerForm";
import ActionButton from "@/components/forms/ActionButton";
import { Badge } from "@/components/ui/badge";
import { resendInviteAction, revokeInviteAction } from "@/lib/actions/invites";
import { requireAdmin } from "@/lib/auth/guards";
import { dayLabel } from "@/lib/relative-time";
import { INVITE_DAYS, listInvites, type InviteState } from "@/models/invite.model";

export const metadata: Metadata = { title: "Employer invitations" };

const STATE_LABEL: Record<InviteState, string> = { pending: "Waiting", accepted: "Joined", expired: "Expired", withdrawn: "Withdrawn" };

// Career services invites employers by email. Invited employers skip the verification queue.
export default async function InvitesPage() {
    await requireAdmin();
    const invites = await listInvites();

    return (
        <div className="space-y-4">
            <section aria-labelledby="invite-heading" className="rounded-2xl border bg-card p-5">
                <h1 id="invite-heading" className="page-title">Invite an employer</h1>
                <p className="mb-4 mt-1 max-w-3xl text-sm text-muted-foreground">
                    The contact gets a link that works for {INVITE_DAYS} days. Because you chose the organization, their account is verified as soon as they add its
                    details; they do not wait in the verification queue.
                </p>
                <InviteEmployerForm />
            </section>

            <section aria-labelledby="invites-heading" className="rounded-2xl border bg-card">
                <h2 id="invites-heading" className="border-b p-4 font-semibold">Invitations <span className="tabular text-sm font-normal text-muted-foreground">{invites.length}</span></h2>
                {invites.length === 0 ? <EmptyState icon={MailPlus} title="No invitations yet">Invitations you send are listed here.</EmptyState> : (
                    <ul className="divide-y">
                        {invites.map((invite) => (
                            <li key={invite.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                                <div className="min-w-0">
                                    <p className="font-medium">{invite.orgName}</p>
                                    <p className="truncate text-xs text-muted-foreground">{invite.email}</p>
                                    <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                                        <Badge variant={invite.state === "accepted" ? "secondary" : "outline"} className="font-normal">{STATE_LABEL[invite.state]}</Badge>
                                        Sent {dayLabel(invite.sentAt)}{invite.inviterName && ` by ${invite.inviterName}`}
                                        {invite.state === "pending" && ` · link works until ${dayLabel(invite.expiresAt)}`}
                                        {invite.state === "accepted" && invite.acceptedAt && ` · joined ${dayLabel(invite.acceptedAt)}`}
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    {invite.state === "accepted" && invite.acceptedSlug && (
                                        <Link href={`/u/${invite.acceptedSlug}`} className="text-sm font-medium text-primary underline-offset-2 hover:underline">View account</Link>
                                    )}
                                    {(invite.state === "pending" || invite.state === "expired") && (
                                        <ActionButton action={resendInviteAction.bind(null, invite.id)} size="sm" variant="outline" pendingText="Sending…"
                                            aria-label={`Send the invitation to ${invite.orgName} again`}>Send again</ActionButton>
                                    )}
                                    {invite.state === "pending" && (
                                        <ActionButton action={revokeInviteAction.bind(null, invite.id)} size="sm" variant="ghost" className="text-destructive" pendingText="Withdrawing…"
                                            aria-label={`Withdraw the invitation to ${invite.orgName}`}>Withdraw</ActionButton>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
}
