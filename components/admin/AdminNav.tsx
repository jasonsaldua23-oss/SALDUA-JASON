"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
    BarChart3, BookOpen, BriefcaseBusiness, CalendarDays, ClipboardList, FileCheck2, Flag, FlaskConical, LayoutDashboard, Mail, MailPlus, Megaphone, Newspaper, ScrollText,
    SlidersHorizontal, UserCheck, Users, type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

type AdminLink = { href: string, label: string, icon: LucideIcon };

// 17 pages in small groups by job, so the one you want is found by its group instead of by reading the whole list
const GROUPS: { label?: string, links: AdminLink[] }[] = [
    { links: [{ href: "/admin", label: "Overview", icon: LayoutDashboard }] },
    { label: "To review", links: [
        { href: "/admin/verifications", label: "Verifications", icon: UserCheck },
        { href: "/admin/evidence", label: "Proof review", icon: FileCheck2 },
        { href: "/admin/reports", label: "Reports", icon: Flag },
    ] },
    { label: "People", links: [
        { href: "/admin/users", label: "Users", icon: Users },
        { href: "/admin/invites", label: "Employer invites", icon: MailPlus },
    ] },
    { label: "Content", links: [
        { href: "/admin/posts", label: "Posts", icon: Newspaper },
        { href: "/admin/jobs", label: "Jobs", icon: BriefcaseBusiness },
        { href: "/admin/announcements", label: "Announcements", icon: Megaphone },
        { href: "/admin/events", label: "Events", icon: CalendarDays },
    ] },
    { label: "Results", links: [
        { href: "/admin/tracer", label: "Tracer results", icon: ClipboardList },
        { href: "/admin/outcomes", label: "Outcomes", icon: BarChart3 },
        { href: "/admin/evaluation", label: "Evaluation", icon: FlaskConical },
    ] },
    { label: "Setup", links: [
        { href: "/admin/catalogue", label: "Catalogue", icon: BookOpen },
        { href: "/admin/settings", label: "Match weights", icon: SlidersHorizontal },
        { href: "/admin/audit", label: "Audit log", icon: ScrollText },
        { href: "/dev/mailbox", label: "Sent emails", icon: Mail },
    ] },
];

// a client component, because the admin layout is kept (not re-rendered) while moving between admin pages.
// counts: what is waiting on each review page, e.g. { "/admin/verifications": 2 }
const AdminNav = ({ counts = {} }: { counts?: Record<string, number> }) => {
    const pathname = usePathname();
    const router = useRouter();
    const [pending, setPending] = useState<string | null>(null);
    const listRef = useRef<HTMLDivElement>(null);
    useEffect(() => setPending(null), [pathname]);
    // keep the active tab visible inside the horizontal phone strip without scrolling the page vertically
    useEffect(() => {
        const list = listRef.current;
        if (!list || list.scrollWidth <= list.clientWidth) return;
        const activeLink = list.querySelector<HTMLElement>("[aria-current='page']");
        activeLink?.scrollIntoView({ inline: "nearest", block: "nearest" });
    }, [pathname]);
    // a page is fetched ahead when the pointer or keyboard reaches its link, not all 17 every time the area opens
    const warm = (href: string) => router.prefetch(href);

    return (
        <nav aria-label="Admin" className="min-w-0 md:sticky md:top-24 md:self-start">
            {/* relative: the screen-reader-only text in the counts is positioned inside this strip, so it scrolls with it
                instead of widening the page on phones */}
            <div ref={listRef} className="relative flex gap-1 overflow-x-auto py-1 md:block md:space-y-5 md:overflow-visible md:py-0">
                {GROUPS.map((group, index) => (
                    <div key={group.label ?? index} className="contents md:block">
                        {group.label && <p className="group-label mb-1 hidden px-3 md:block" id={`admin-group-${index}`}>{group.label}</p>}
                        <ul className="contents md:block md:space-y-0.5" aria-labelledby={group.label ? `admin-group-${index}` : undefined}>
                            {group.links.map(({ href, label, icon: Icon }) => {
                                const active = href === "/admin" ? pathname === href : pathname.startsWith(href);
                                const current = pending ? href === pending : active;
                                const count = counts[href] ?? 0;
                                return (
                                    <li key={href} className="shrink-0">
                                        <Link href={href} onClick={() => { if (!active) setPending(href); }} aria-current={active ? "page" : undefined}
                                            onPointerEnter={() => warm(href)} onFocus={() => warm(href)}
                                            className={cn("flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-card hover:text-foreground",
                                                current && "bg-card text-foreground shadow-[0_0_0_1px_hsl(var(--border))]")}>
                                            <Icon className={cn("h-4 w-4", current ? "text-primary" : "text-muted-foreground")} aria-hidden="true" />
                                            <span className="flex-1">{label}</span>
                                            {count > 0 && (
                                                <span className="tabular rounded-full bg-secondary px-1.5 text-xs font-semibold text-secondary-foreground">
                                                    {count}<span className="sr-only"> waiting</span>
                                                </span>
                                            )}
                                        </Link>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                ))}
            </div>
        </nav>
    );
}

export default AdminNav;
