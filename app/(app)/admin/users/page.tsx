import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown, UserPlus, Users } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import PageHeader from "@/components/layout/PageHeader";
import RoleForm from "@/components/admin/RoleForm";
import StaffAccountForm from "@/components/admin/StaffAccountForm";
import ActionButton from "@/components/forms/ActionButton";
import { inputClass } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { resendStaffLinkAction, setSuspendedAction } from "@/lib/actions/admin";
import { requireAdmin } from "@/lib/auth/guards";
import { isWaitingForPassword } from "@/lib/auth/service";
import { ROLES, ROLE_LABELS, isCommunityRole, type Role } from "@/lib/constants";
import { parsePage } from "@/lib/forms";
import { dayLabel } from "@/lib/relative-time";
import { rolesAvailableTo, searchUsers } from "@/models/admin.model";
import type { UserStatus } from "@/models/user.model";

export const metadata: Metadata = { title: "Users" };

const STATUSES: Record<UserStatus, string> = {
    active: "Verified", pending: "Waiting for verification", rejected: "Sent back", suspended: "Suspended",
    onboarding: "Signing up", unverified_email: "Email not confirmed",
};

export default async function AdminUsersPage({ searchParams }: { searchParams: { q?: string, role?: string, status?: string, page?: string } }) {
    const viewer = await requireAdmin();
    const role = ROLES.find((r) => r === searchParams.role) as Role | undefined;
    const status = (Object.keys(STATUSES) as UserStatus[]).find((s) => s === searchParams.status);
    const q = searchParams.q?.trim().slice(0, 100) || undefined;
    const { users, total, page, pageCount } = await searchUsers({ q, role, status, page: parsePage(searchParams.page) });
    const availableByUser = new Map<number, Role[]>(
        await Promise.all(users
            .filter((u) => u.id !== viewer.id && isCommunityRole(u.role))
            .map(async (u) => [u.id, await rolesAvailableTo(u.id)] as const)),
    );
    const pageLink = (target: number) => `/admin/users?${new URLSearchParams({ ...(q ? { q } : {}), ...(role ? { role } : {}), ...(status ? { status } : {}), page: String(target) })}`;

    return (
        <div className="space-y-4">
        <PageHeader id="users-heading" className="mb-2" title={<>Users <span className="tabular text-base font-normal text-muted-foreground">{total}</span></>}
            description="Every account: change a graduate's or employer's role, suspend or reinstate an account, or add a staff account." />
        <details className="group rounded-2xl border bg-card">
            <summary className="flex cursor-pointer list-none items-center gap-2 p-4 font-semibold [&::-webkit-details-marker]:hidden">
                <UserPlus className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" /> Add a staff account
                <span className="text-sm font-normal text-muted-foreground">faculty or research reviewer</span>
                <ChevronDown className="ml-auto h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="border-t p-4">
                <p className="mb-3 text-sm text-muted-foreground">
                    Staff accounts are not part of the community: they have no profile and cannot post or message. Faculty see graduate
                    outcomes and tracer results (totals only). Reviewers see only the blinded evaluation cases.
                </p>
                <StaffAccountForm />
            </div>
        </details>
        <section aria-labelledby="users-heading" className="overflow-hidden rounded-2xl border bg-card">
            <div className="space-y-3 border-b p-4">
                <form method="get" role="search" className="flex flex-wrap items-end gap-2">
                    <div className="min-w-[12rem] flex-1 space-y-1">
                        <label htmlFor="q" className="text-sm font-medium">Name, email or organization</label>
                        <input id="q" name="q" type="search" defaultValue={q} className={inputClass} />
                    </div>
                    <div className="space-y-1">
                        <label htmlFor="role" className="text-sm font-medium">Role</label>
                        <select id="role" name="role" defaultValue={role ?? ""} className={inputClass}>
                            <option value="">Any role</option>
                            {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                        </select>
                    </div>
                    <div className="space-y-1">
                        <label htmlFor="status" className="text-sm font-medium">Status</label>
                        <select id="status" name="status" defaultValue={status ?? ""} className={inputClass}>
                            <option value="">Any status</option>
                            {Object.entries(STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                    </div>
                    <Button type="submit" variant="outline">Filter</Button>
                </form>
            </div>

            {users.length === 0 ? <EmptyState icon={Users} title="Nobody matches">Try fewer filters.</EmptyState> : (
                <ul className="divide-y">
                    {users.map((user) => {
                        const name = `${user.firstName} ${user.lastName}`;
                        const self = user.id === viewer.id;
                        const staff = !isCommunityRole(user.role);
                        const waiting = isWaitingForPassword(user);
                        return (
                            // details on the left, actions in a right-aligned column, so the buttons line up row after row
                            <li key={user.id} className="grid gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                                <div className="min-w-0">
                                    <p className="font-medium">
                                        {staff ? name : <Link href={`/u/${user.slug}`} className="underline-offset-2 hover:underline">{name}</Link>}
                                        {self && <span className="ml-1 text-xs text-muted-foreground">(you)</span>}
                                    </p>
                                    <p className="truncate text-xs text-muted-foreground">{user.email}{user.detail && ` · ${user.detail}`}</p>
                                    <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                                        <Badge variant="secondary" className="font-normal">{ROLE_LABELS[user.role]}</Badge>
                                        <Badge variant={user.status === "suspended" ? "destructive" : user.status === "active" ? "outline" : "secondary"} className="font-normal">
                                            {waiting && user.status === "active" ? "Has not chosen a password yet" : STATUSES[user.status]}
                                        </Badge>
                                        Joined {dayLabel(user.createdAt)}{user.lastSeenAt && ` · last seen ${dayLabel(user.lastSeenAt)}`}
                                    </p>
                                </div>
                                {!self && (
                                    <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                                        {!staff && <RoleForm userId={user.id} name={name} role={user.role} available={availableByUser.get(user.id) ?? []} />}
                                        {waiting && user.status === "active" && (
                                            <ActionButton action={resendStaffLinkAction.bind(null, user.id)} size="sm" variant="outline" pendingText="Sending…"
                                                aria-label={`Email ${name} a new password link`}>Send link again</ActionButton>
                                        )}
                                        {user.status === "active" && (
                                            <ActionButton action={setSuspendedAction.bind(null, user.id, true)} size="sm" variant="ghost" className="text-destructive"
                                                aria-label={`Suspend ${name}`}>Suspend</ActionButton>
                                        )}
                                        {user.status === "suspended" && (
                                            <ActionButton action={setSuspendedAction.bind(null, user.id, false)} size="sm" variant="outline" aria-label={`Reinstate ${name}`}>Reinstate</ActionButton>
                                        )}
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
            {pageCount > 1 && (
                <nav aria-label="Pages" className="flex items-center justify-between border-t p-3 text-sm">
                    {page > 1 ? <Link href={pageLink(page - 1)} className="font-medium text-primary hover:underline">Previous</Link> : <span />}
                    <span className="text-muted-foreground">Page {page} of {pageCount}</span>
                    {page < pageCount ? <Link href={pageLink(page + 1)} className="font-medium text-primary hover:underline">Next</Link> : <span />}
                </nav>
            )}
        </section>
        </div>
    );
}
