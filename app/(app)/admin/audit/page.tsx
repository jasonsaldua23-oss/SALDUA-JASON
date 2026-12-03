import type { Metadata } from "next";
import Link from "next/link";
import { ScrollText } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import { inputClass } from "@/components/forms/FormField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth/guards";
import { AUDIT_GROUPS, listAudit, type AuditGroup } from "@/lib/audit";
import { fullDateTime } from "@/lib/relative-time";
import PageHeader from "@/components/layout/PageHeader";

export const metadata: Metadata = { title: "Audit log" };
export const dynamic = "force-dynamic";

// who did what and when: sign-ins and other security events, and every career services decision
export default async function AdminAuditPage({ searchParams }: { searchParams: { q?: string, group?: string, page?: string } }) {
    await requireAdmin();
    const group = (Object.keys(AUDIT_GROUPS) as AuditGroup[]).find((g) => g === searchParams.group);
    const q = searchParams.q?.trim().slice(0, 100) || undefined;
    const { entries, total, page, pageCount } = await listAudit({ group, q, page: Number(searchParams.page) || 1 });
    const pageLink = (target: number) => `/admin/audit?${new URLSearchParams({ ...(q ? { q } : {}), ...(group ? { group } : {}), page: String(target) })}`;

    return (
        <>
        <PageHeader id="audit-heading" title={<>Audit log <span className="tabular text-base font-normal text-muted-foreground">{total}</span></>}
            description="Every sign-in, security change and career services decision, newest first. Entries cannot be edited or deleted." />
        <section aria-labelledby="audit-heading" className="overflow-hidden rounded-2xl border bg-card">
            <div className="space-y-3 border-b p-4">
                <form method="get" role="search" className="flex flex-wrap items-end gap-2">
                    <div className="min-w-[12rem] flex-1 space-y-1">
                        <label htmlFor="q" className="text-sm font-medium">Name, email, item or IP address</label>
                        <input id="q" name="q" type="search" defaultValue={q} className={inputClass} />
                    </div>
                    <div className="space-y-1">
                        <label htmlFor="group" className="text-sm font-medium">Kind</label>
                        <select id="group" name="group" defaultValue={group ?? ""} className={inputClass}>
                            <option value="">Everything</option>
                            {(Object.entries(AUDIT_GROUPS) as [AuditGroup, string][]).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                    </div>
                    <Button type="submit" variant="outline">Filter</Button>
                </form>
            </div>

            {entries.length === 0 ? <EmptyState icon={ScrollText} title="No entries">Nothing matches. Try fewer filters.</EmptyState> : (
                <ol className="divide-y">
                    {entries.map((entry) => (
                        <li key={entry.id} className="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-[9.5rem_minmax(0,1fr)] sm:gap-4">
                            <time dateTime={entry.createdAt} className="tabular text-xs text-muted-foreground sm:pt-0.5">{fullDateTime(entry.createdAt)}</time>
                            <div className="min-w-0 space-y-0.5 text-sm">
                                <p className="break-words">
                                    <span className="font-medium">{entry.label}</span>
                                    {entry.targetLabel && <span> · {entry.targetLabel}</span>}
                                    {entry.group && <Badge variant="secondary" className="ml-2 align-middle font-normal">{AUDIT_GROUPS[entry.group]}</Badge>}
                                </p>
                                {entry.details && <p className="break-words text-muted-foreground">{entry.details}</p>}
                                <p className="break-words text-xs text-muted-foreground">
                                    {entry.actorName ? `By ${entry.actorName} (${entry.actorEmail})` : entry.actorEmail ? `Email typed: ${entry.actorEmail}` : "Nobody signed in"}
                                    {entry.ip && ` · IP ${entry.ip}`}
                                </p>
                            </div>
                        </li>
                    ))}
                </ol>
            )}
            {pageCount > 1 && (
                <nav aria-label="Pages" className="flex items-center justify-between border-t p-3 text-sm">
                    {page > 1 ? <Link href={pageLink(page - 1)} className="font-medium text-primary hover:underline">Newer</Link> : <span />}
                    <span className="text-muted-foreground">Page {page} of {pageCount}</span>
                    {page < pageCount ? <Link href={pageLink(page + 1)} className="font-medium text-primary hover:underline">Older</Link> : <span />}
                </nav>
            )}
        </section>
        </>
    );
}
