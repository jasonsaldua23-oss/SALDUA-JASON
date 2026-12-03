import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Bell, Briefcase, CircleCheck, GraduationCap } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import UserAvatar from "@/components/UserAvatar";
import { MarkNotificationsRead } from "@/components/messaging/MarkRead";
import { Card } from "@/components/ui/card";
import { isCommunityRole } from "@/lib/constants";
import { fileUrl } from "@/lib/files";
import { describeNotification } from "@/lib/notification-text";
import { fullDateTime, timeAgo } from "@/lib/relative-time";
import { cn } from "@/lib/utils";
import { getViewer } from "@/lib/viewer";
import { listNotifications } from "@/models/notification.model";

export const metadata: Metadata = { title: "Notifications" };

const SYSTEM_ICONS: Record<string, typeof Bell> = { job_match: Briefcase, application_status: Briefcase, verified: CircleCheck };

export default async function NotificationsPage() {
    const viewer = await getViewer();
    if (!isCommunityRole(viewer.role)) notFound();
    const notifications = await listNotifications(viewer.id);

    return (
        <div className="mx-auto max-w-2xl space-y-3">
            <h1 className="page-title">Notifications</h1>
            {notifications.length === 0 ? (
                <Card>
                    <EmptyState icon={Bell} title="Nothing new">
                        Reactions, comments, connection requests, job matches and mentorship updates will show here.
                    </EmptyState>
                </Card>
            ) : (
                <Card className="overflow-hidden">
                    <ul className="divide-y">
                        {notifications.map((notification) => {
                            const { text, href } = describeNotification(notification);
                            const Icon = SYSTEM_ICONS[notification.type] ?? GraduationCap;
                            const unread = !notification.readAt;
                            return (
                                <li key={notification.id}>
                                    <Link href={href} className={cn("flex items-start gap-3 px-4 py-3 hover:bg-muted/60", unread && "bg-secondary/60")}>
                                        {notification.actor
                                            ? <UserAvatar firstName={notification.actor.firstName} lastName={notification.actor.lastName} photoUrl={fileUrl(notification.actor.photoFileId)} className="h-11 w-11 text-sm" />
                                            : <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary"><Icon className="h-5 w-5" aria-hidden="true" /></span>}
                                        <span className="min-w-0 flex-1">
                                            <span className={cn("block text-sm", unread && "font-semibold")}>
                                                {unread && <span className="sr-only">New: </span>}{text}
                                            </span>
                                            <time dateTime={notification.createdAt} title={fullDateTime(notification.createdAt)} className="text-xs text-muted-foreground">
                                                {timeAgo(notification.createdAt)}
                                            </time>
                                        </span>
                                        {unread && <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />}
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                </Card>
            )}
            <MarkNotificationsRead newestId={notifications.find((n) => !n.readAt)?.id} />
        </div>
    );
}
