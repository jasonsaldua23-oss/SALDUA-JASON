import type { Metadata } from "next";
import Link from "next/link";
import { FileCheck2, Flag, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth/guards";
import { adminStats, employmentBreakdown } from "@/models/admin.model";
import { countPendingEvidence } from "@/models/evidence.model";

export const metadata: Metadata = { title: "Admin" };

const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

export default async function AdminOverviewPage() {
    await requireAdmin();
    const [stats, employment, proofs] = await Promise.all([adminStats(), employmentBreakdown(), countPendingEvidence()]);
    const alumniTotal = employment.reduce((sum, row) => sum + row.n, 0);

    const groups: { title: string, tiles: { label: string, value: number | string, href?: string }[] }[] = [
        { title: "Members", tiles: [
            { label: "Verified alumni", value: stats.alumni, href: "/admin/users?role=alumni&status=active" },
            { label: "Verified employers", value: stats.employers, href: "/admin/users?role=employer&status=active" },
            { label: "Waiting for verification", value: stats.pending, href: "/admin/verifications" },
            { label: "Active in the last 30 days", value: stats.activeLast30 },
        ] },
        { title: "Careers", tiles: [
            { label: "Open jobs", value: stats.openJobs, href: "/admin/jobs" },
            { label: "Active applications", value: stats.applications },
            { label: "Hired through Skillbridge", value: stats.hired },
            { label: "Development plans", value: stats.plans },
        ] },
        { title: "Community", tiles: [
            { label: "Posts in the last 30 days", value: stats.postsLast30, href: "/admin/posts" },
            { label: "Connections", value: stats.connections },
            { label: "Active mentorships", value: stats.mentorships },
            { label: "Tracer survey response rate", value: `${percent(stats.tracerResponses, stats.alumni)}%`, href: "/admin/tracer" },
        ] },
    ];

    return (
        <div className="space-y-5">
            <h1 className="text-2xl font-bold tracking-tight">Overview</h1>

            {(stats.pending > 0 || stats.openReports > 0 || proofs > 0) && (
                <div className="flex flex-wrap gap-2">
                    {stats.pending > 0 && (
                        <Button asChild><Link href="/admin/verifications"><UserCheck className="mr-1.5 h-4 w-4" aria-hidden="true" />Review {stats.pending} verification{stats.pending === 1 ? "" : "s"}</Link></Button>
                    )}
                    {proofs > 0 && (
                        <Button asChild variant="outline"><Link href="/admin/evidence"><FileCheck2 className="mr-1.5 h-4 w-4" aria-hidden="true" />Check {proofs} proof{proofs === 1 ? "" : "s"}</Link></Button>
                    )}
                    {stats.openReports > 0 && (
                        <Button asChild variant="outline"><Link href="/admin/reports"><Flag className="mr-1.5 h-4 w-4" aria-hidden="true" />{stats.openReports} open report{stats.openReports === 1 ? "" : "s"}</Link></Button>
                    )}
                </div>
            )}

            {groups.map((group) => (
                <section key={group.title} aria-labelledby={`stats-${group.title}`} className="space-y-2">
                    <h2 id={`stats-${group.title}`} className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{group.title}</h2>
                    <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                        {group.tiles.map((tile) => (
                            <li key={tile.label} className="rounded-2xl border bg-card p-4">
                                <p className="tabular text-3xl font-extrabold">{tile.value}</p>
                                <p className="mt-1 text-sm text-muted-foreground">
                                    {tile.href ? <Link href={tile.href} className="underline-offset-2 hover:text-foreground hover:underline">{tile.label}</Link> : tile.label}
                                </p>
                            </li>
                        ))}
                    </ul>
                </section>
            ))}

            <section aria-labelledby="employment-heading" className="rounded-2xl border bg-card p-5">
                <h2 id="employment-heading" className="font-semibold">Verified alumni by employment status</h2>
                <p className="mb-3 text-xs text-muted-foreground">From the graduate tracer survey. {stats.planStepsDone} development plan step{stats.planStepsDone === 1 ? "" : "s"} finished so far.</p>
                <ul className="space-y-3">
                    {employment.map((row) => (
                        <li key={row.status} className="space-y-1 text-sm">
                            <div className="flex items-baseline justify-between gap-3">
                                <span className="min-w-0 truncate" title={row.status}>{row.status}</span>
                                <span className="tabular shrink-0 text-right text-xs text-muted-foreground">{row.n} · {percent(row.n, alumniTotal)}%</span>
                            </div>
                            <span className="block h-2.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
                                <span className="block h-full rounded-full bg-primary" style={{ width: `${percent(row.n, alumniTotal)}%` }} />
                            </span>
                        </li>
                    ))}
                </ul>
            </section>
        </div>
    );
}
