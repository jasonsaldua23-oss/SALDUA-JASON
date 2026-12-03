import Link from "next/link";
import { Compass, LayoutDashboard, UserSearch } from "lucide-react";
import MatchBadge from "@/components/jobs/MatchBadge";
import { Button } from "@/components/ui/button";
import { rankedJobsFor } from "@/lib/jobs";
import type { Viewer } from "@/lib/viewer";
import { countOpenReports, countPendingVerifications } from "@/models/admin.model";
import { countPendingEvidence } from "@/models/evidence.model";
import { hiringStats, listInvitesFor } from "@/models/hiring.model";

const Row = ({ label, value, href }: { label: string, value: number, href: string }) => (
    <li>
        <Link href={href} className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 text-sm hover:bg-accent">
            <span className="text-muted-foreground">{label}</span><span className="tabular text-base font-semibold">{value}</span>
        </Link>
    </li>
);

// what matters to this role today, beside the feed
const Panel = ({ icon: Icon, title, children }: { icon: typeof Compass, title: string, children: React.ReactNode }) => (
    <section aria-label={title} className="space-y-3 rounded-2xl border bg-card p-5">
        <h2 className="flex items-center gap-2 text-base font-semibold"><Icon className="h-4 w-4 text-primary" aria-hidden="true" />{title}</h2>
        {children}
    </section>
);

const panelButton = "w-full";

// beside the community feed: what matters to this role today
const RoleSidePanel = async ({ viewer }: { viewer: Viewer }) => {
    if (viewer.role === "alumni") {
        const [ranked, inviteList] = await Promise.all([rankedJobsFor(viewer.id), listInvitesFor(viewer.id)]);
        const best = ranked[0];
        const invites = inviteList.filter((invite) => !invite.applied).length;
        return (
            <Panel icon={Compass} title="Your career">
                {best && (
                    <div>
                        <p className="text-xs text-muted-foreground">Best match right now</p>
                        <Link href={`/jobs/${best.job.id}`} className="font-semibold leading-snug text-primary underline-offset-2 hover:underline">{best.job.title}</Link>
                        <p className="text-sm text-muted-foreground">{best.job.orgName}</p>
                        <div className="mt-2 inline-flex"><MatchBadge score={best.match.score} missingRequired={best.match.missingRequired.length > 0} /></div>
                    </div>
                )}
                {invites > 0 && <p className="rounded-lg bg-secondary px-3 py-2 text-xs font-medium text-secondary-foreground">{invites} employer invitation{invites === 1 ? "" : "s"} waiting</p>}
                <Button asChild size="sm" className={panelButton}><Link href="/career">Open my career</Link></Button>
            </Panel>
        );
    }
    if (viewer.role === "employer") {
        const stats = await hiringStats(viewer.id);
        return (
            <Panel icon={LayoutDashboard} title="Hiring">
                <ul>
                    <Row label="Open jobs" value={stats.openJobs} href="/hiring" />
                    <Row label="Waiting for review" value={stats.toReview} href="/hiring" />
                    <Row label="New this week" value={stats.newThisWeek} href="/hiring" />
                </ul>
                <Button asChild size="sm" className={panelButton}><Link href="/hiring/candidates"><UserSearch className="mr-1.5 h-4 w-4" aria-hidden="true" />Find candidates</Link></Button>
            </Panel>
        );
    }
    const [pendingVerifications, pendingEvidence, openReports] = await Promise.all([
        countPendingVerifications(), countPendingEvidence(), countOpenReports(),
    ]);
    return (
        <Panel icon={LayoutDashboard} title="Career services">
            <ul>
                <Row label="Waiting for verification" value={pendingVerifications} href="/admin/verifications" />
                <Row label="Proof review" value={pendingEvidence} href="/admin/evidence" />
                <Row label="Open reports" value={openReports} href="/admin/reports" />
            </ul>
            <Button asChild size="sm" className={panelButton}><Link href="/admin">Open the dashboard</Link></Button>
        </Panel>
    );
}

export default RoleSidePanel;
