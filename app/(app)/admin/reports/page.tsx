import type { Metadata } from "next";
import Link from "next/link";
import { Flag } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import PageHeader from "@/components/layout/PageHeader";
import ActionButton from "@/components/forms/ActionButton";
import { Badge } from "@/components/ui/badge";
import { resolveReportAction } from "@/lib/actions/admin";
import { requireAdmin } from "@/lib/auth/guards";
import { dayLabel, timeAgo } from "@/lib/relative-time";
import { listReportGroups } from "@/models/admin.model";

export const metadata: Metadata = { title: "Reports" };

const REMOVE_WORDS = { post: "Hide post", comment: "Hide comment", job: "Hide job", user: "Suspend account", message: "Delete message" } as const;
const TYPE_WORDS = { post: "Post", comment: "Comment", job: "Job", user: "Account", message: "Message" } as const;

export default async function AdminReportsPage({ searchParams }: { searchParams: { view?: string } }) {
    await requireAdmin();
    const view = searchParams.view === "handled" ? "handled" : "open";
    const groups = await listReportGroups(view);

    return (
        <>
        <PageHeader id="reports-heading" title="Reports" description="What members reported (posts, comments, jobs, profiles and messages), grouped by item, with the reasons they gave." />
        <section aria-labelledby="reports-heading" className="overflow-hidden rounded-2xl border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b p-4">
                <nav aria-label="Report status" className="flex gap-2 text-sm">
                    {(["open", "handled"] as const).map((target) => (
                        <Link key={target} href={target === "open" ? "/admin/reports" : "/admin/reports?view=handled"} aria-current={view === target ? "page" : undefined}
                            className="rounded-lg border px-3 py-1 font-medium hover:bg-muted aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground">
                            {target === "open" ? "Open" : "Handled"}
                        </Link>
                    ))}
                </nav>
            </div>
            {groups.length === 0 ? (
                <EmptyState icon={Flag} title={view === "open" ? "No open reports" : "Nothing handled yet"}>
                    {view === "open" ? "When members report a post, comment, job or person, it appears here." : "Reports you keep or remove are listed here."}
                </EmptyState>
            ) : (
                <ul className="divide-y">
                    {groups.map((group) => (
                        <li key={`${group.targetType}:${group.targetId}`} className="space-y-3 p-4">
                            <div className="flex flex-wrap items-center gap-2">
                                <Badge variant="secondary">{TYPE_WORDS[group.targetType]}</Badge>
                                <span className="text-sm font-medium">{group.reports.length} report{group.reports.length === 1 ? "" : "s"}</span>
                                {view === "handled" && <Badge variant={group.status === "removed" ? "destructive" : "outline"} className="font-normal">
                                    {group.status === "removed" ? "Removed" : "Kept"}{group.handledAt && ` ${dayLabel(group.handledAt)}`}</Badge>}
                            </div>
                            <blockquote className="rounded-md border-l-4 border-primary/40 bg-muted/40 px-3 py-2 text-sm">
                                <p className="line-clamp-4 whitespace-pre-line">{group.preview.text}</p>
                                {group.preview.owner && <p className="mt-1 text-xs text-muted-foreground">by {group.preview.owner}</p>}
                                {group.preview.href && <Link href={group.preview.href} className="mt-1 inline-block text-xs font-medium text-primary underline-offset-2 hover:underline">Open it</Link>}
                            </blockquote>
                            <ul className="space-y-1 text-sm">
                                {group.reports.map((report) => (
                                    <li key={report.id}>
                                        <span className="font-medium">{report.reason}</span>
                                        <span className="text-muted-foreground"> · {report.reporterName}, {timeAgo(report.createdAt)}</span>
                                        {report.details && <p className="text-muted-foreground">&ldquo;{report.details}&rdquo;</p>}
                                    </li>
                                ))}
                            </ul>
                            {view === "open" && (
                                <div className="flex flex-wrap gap-2">
                                    <ActionButton action={resolveReportAction.bind(null, group.targetType, group.targetId, "kept")} size="sm" variant="outline">
                                        Keep, nothing wrong
                                    </ActionButton>
                                    {!group.preview.gone && (
                                        <ActionButton action={resolveReportAction.bind(null, group.targetType, group.targetId, "removed")} size="sm" variant="destructive">
                                            {REMOVE_WORDS[group.targetType]}
                                        </ActionButton>
                                    )}
                                </div>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </section>
        </>
    );
}
