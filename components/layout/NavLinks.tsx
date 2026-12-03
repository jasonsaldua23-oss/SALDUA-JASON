"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
    BarChart3, Bell, BriefcaseBusiness, CalendarDays, ClipboardCheck, ClipboardList, Compass, LayoutDashboard, MessageSquareText, Sprout, UserSearch, Users,
    type LucideIcon,
} from "lucide-react";
import { isGuestPath } from "@/lib/auth/preview";
import type { Role } from "@/lib/constants";
import { cn } from "@/lib/utils";

const warmed = new Set<string>();
const warmQueue: string[] = [];
let warming = false;

const drainWarmQueue = async () => {
    if (warming) return;
    warming = true;
    while (warmQueue.length > 0) {
        const href = warmQueue.shift()!;
        try {
            await fetch(href, { headers: { RSC: "1" }, credentials: "same-origin" });
        } catch {
            warmed.delete(href);
        }
    }
    warming = false;
};

export const warmRoutes = (router: ReturnType<typeof useRouter>, hrefs: string[]) => {
    for (const href of hrefs) router.prefetch(href);
    if (process.env.NODE_ENV !== "development") return;
    for (const href of hrefs) {
        if (!warmed.has(href)) {
            warmed.add(href);
            warmQueue.push(href);
        }
    }
    const timer = setTimeout(() => {
        void drainWarmQueue();
    }, 300);
    return () => clearTimeout(timer);
};

// utility: on computers it sits at the right end of the dock as an icon; on phones it is a tab like the others
type NavItem = { href: string, label: string, short?: string, icon: LucideIcon, utility?: boolean };

const COMMUNITY: NavItem = { href: "/feed", label: "Community", short: "Feed", icon: Sprout };
const MESSAGES: NavItem = { href: "/messaging", label: "Messages", short: "Chat", icon: MessageSquareText, utility: true };
const NOTIFICATIONS: NavItem = { href: "/notifications", label: "Notifications", short: "Alerts", icon: Bell, utility: true };

// each role gets the sections that are theirs: graduates grow a career, employers hire, career services runs the system.
// Plans, mentorship, the tracer survey and events are in the account menu.
const NAV: Record<Role | "guest", NavItem[]> = {
    // the guest preview: People and Messages open the "Join Skillbridge to continue" prompt (components/guest/SignInPrompt.tsx)
    guest: [
        COMMUNITY,
        { href: "/network", label: "People", icon: Users },
        { href: "/jobs", label: "Jobs", icon: BriefcaseBusiness },
        { href: "/events", label: "Events", icon: CalendarDays },
        MESSAGES,
    ],
    alumni: [
        COMMUNITY,
        { href: "/network", label: "People", icon: Users },
        { href: "/jobs", label: "Jobs", icon: BriefcaseBusiness },
        { href: "/career", label: "My career", short: "Career", icon: Compass },
        MESSAGES, NOTIFICATIONS,
    ],
    employer: [
        COMMUNITY,
        { href: "/hiring", label: "Hiring", icon: LayoutDashboard },
        { href: "/hiring/candidates", label: "Candidates", icon: UserSearch },
        MESSAGES, NOTIFICATIONS,
    ],
    admin: [
        COMMUNITY,
        { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
        { href: "/jobs", label: "Jobs", icon: BriefcaseBusiness },
        MESSAGES, NOTIFICATIONS,
    ],
    // staff accounts are not in the community: faculty read aggregate reports, reviewers rate blinded cases
    faculty: [
        { href: "/outcomes", label: "Outcomes", icon: BarChart3 },
        { href: "/outcomes/tracer", label: "Tracer results", short: "Tracer", icon: ClipboardList },
        { href: "/events", label: "Events", icon: CalendarDays },
    ],
    reviewer: [
        { href: "/review", label: "Review cases", short: "Review", icon: ClipboardCheck },
    ],
};

const Badge = ({ count, className }: { count: number, className?: string }) => (
    <span aria-hidden="true" className={cn(
        "tabular flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground ring-2 ring-card", className
    )}>
        {count > 99 ? "99+" : count}
    </span>
);

// badges: unread or waiting counts per section, e.g. { "/messaging": 2 }
const NavLinks = ({ role, badges = {} }: { role: Role | "guest", badges?: Record<string, number> }) => {
    const pathname = usePathname();
    const router = useRouter();
    const items = NAV[role];
    // the clicked section lights up at once, before its page has arrived
    const [pending, setPending] = useState<string | null>(null);
    useEffect(() => setPending(null), [pathname]);
    // fetch the sections ahead so a tap shows them at once; guests only get the pages they may open
    // (the others would only fetch the sign-in page), and staff have no search
    useEffect(() => warmRoutes(router, role === "guest"
        ? items.map((item) => item.href).filter(isGuestPath)
        : [...items.map((item) => item.href), ...(role === "faculty" || role === "reviewer" ? [] : ["/search"])]), [router, items, role]);
    // the most specific section wins, so /hiring/candidates marks Candidates rather than Hiring
    const active = items.map((item) => item.href).filter((href) => pathname === href || pathname.startsWith(`${href}/`))
        .sort((a, b) => b.length - a.length)[0];
    const firstUtility = items.findIndex((item) => item.utility);

    return (
        <ul className="grid auto-cols-fr grid-flow-col lg:flex lg:items-center lg:gap-1">
            {items.map(({ href, label, short, icon: Icon, utility }, index) => {
                const current = href === (pending ?? active);
                const count = badges[href] ?? 0;
                return (
                    <li key={href} className={cn(index === firstUtility && "lg:ml-auto")}>
                        <Link
                            href={href}
                            prefetch={role !== "guest" || isGuestPath(href) ? true : false}
                            onClick={() => { if (href !== active) setPending(href); }}
                            aria-current={href === active ? "page" : undefined}
                            title={utility ? label : undefined}
                            className={cn(
                                "relative flex items-center rounded-lg text-muted-foreground transition-colors hover:text-foreground lg:hover:bg-accent",
                                // phones: a tab in the bottom bar
                                "h-16 flex-col justify-center gap-1 text-[11px] font-medium",
                                // computers: a text link in the header; messages and notifications are icon buttons
                                utility
                                    ? "lg:h-9 lg:w-9 lg:justify-center lg:gap-0"
                                    : "lg:h-9 lg:flex-row lg:gap-2 lg:px-3 lg:text-sm",
                                current && "text-primary hover:text-primary lg:bg-secondary lg:hover:bg-secondary",
                            )}
                        >
                            <span className="relative">
                                <Icon className="h-5 w-5 lg:h-[1.125rem] lg:w-[1.125rem]" aria-hidden="true" />
                                {count > 0 && <Badge count={count} className={cn("absolute -right-2.5 -top-2", !utility && "lg:hidden")} />}
                            </span>
                            {short && <span aria-hidden="true" className="lg:hidden">{short}</span>}
                            <span className={cn(short ? "sr-only" : utility && "lg:sr-only", !utility && short && "lg:not-sr-only")}>{label}</span>
                            {/* on computers a section's count follows its label, so it never covers the text */}
                            {count > 0 && !utility && <Badge count={count} className="hidden ring-0 lg:flex" />}
                            {count > 0 && <span className="sr-only">, {count} new</span>}
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
}

export default NavLinks;
