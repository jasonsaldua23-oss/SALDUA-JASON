import type { Metadata } from "next";
import Link from "next/link";
import { Megaphone, Plus } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import ActionButton from "@/components/forms/ActionButton";
import { formatDate } from "@/components/jobs/JobCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { deleteAnnouncementAction } from "@/lib/actions/campus";
import { requireAdmin } from "@/lib/auth/guards";
import { dayLabel } from "@/lib/relative-time";
import { manilaToday } from "@/lib/time";
import { AUDIENCES, listAllAnnouncements } from "@/models/campus.model";
import PageHeader from "@/components/layout/PageHeader";

export const metadata: Metadata = { title: "Announcements" };

export default async function AdminAnnouncementsPage({ searchParams }: { searchParams: { saved?: string } }) {
    await requireAdmin();
    const announcements = await listAllAnnouncements();
    const today = manilaToday();

    return (
        <>
        <PageHeader id="announcements-heading" title="Announcements"
            description="Notes from career services, shown beside the community feed and on the Events page."
            actions={<Button asChild><Link href="/admin/announcements/new"><Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />New announcement</Link></Button>} />
        <section aria-labelledby="announcements-heading" className="overflow-hidden rounded-2xl border bg-card">
            {searchParams.saved && <p role="status" className="border-b bg-met/5 px-4 py-2 text-sm font-medium text-met">Announcement saved.</p>}
            {announcements.length === 0 ? (
                <EmptyState icon={Megaphone} title="No announcements yet">They appear beside everyone&apos;s community feed under From career services, and on the Events page.</EmptyState>
            ) : (
                <ul className="divide-y">
                    {announcements.map((item) => {
                        const expired = !!item.showUntil && item.showUntil < today;
                        return (
                            <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
                                <div className="min-w-0 flex-1">
                                    <h2 className="font-semibold">{item.title}</h2>
                                    <p className="line-clamp-2 text-sm text-muted-foreground">{item.body}</p>
                                    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                        <Badge variant="secondary" className="font-normal">{AUDIENCES[item.audience]}</Badge>
                                        Posted {dayLabel(item.createdAt)}
                                        {item.showUntil && ` · ${expired ? "ended" : "shown until"} ${formatDate(item.showUntil)}`}
                                        {expired && <Badge variant="outline" className="font-normal">Hidden</Badge>}
                                    </p>
                                </div>
                                <div className="flex gap-2">
                                    <Button asChild size="sm" variant="outline"><Link href={`/admin/announcements/${item.id}`}>Edit</Link></Button>
                                    <ActionButton action={deleteAnnouncementAction.bind(null, item.id)} size="sm" variant="ghost" className="text-destructive"
                                        aria-label={`Remove ${item.title}`}>Remove</ActionButton>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
        </>
    );
}
