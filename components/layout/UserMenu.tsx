"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
    CalendarDays, ClipboardList, Compass, HeartHandshake, LayoutDashboard, LogOut, Route, Settings, ShieldCheck, UserRound, UserSearch,
} from "lucide-react";
import UserAvatar from "@/components/UserAvatar";
import LazyDropdownMenu from "@/components/ui/lazy-dropdown-menu";
import { logoutAction } from "@/lib/actions/auth";
import { ROLE_LABELS, isCommunityRole, type Role } from "@/lib/constants";
import { warmRoutes } from "./NavLinks";

type MenuUser = { firstName: string, lastName: string, role: Role, slug: string, photoUrl: string | null };

// the pages behind each role's menu links, fetched ahead only once the menu is opened (not on every page load)
const ROLE_ROUTES: Record<Role, string[]> = {
    alumni: ["/career", "/plans", "/mentorship", "/tracer"],
    employer: ["/hiring", "/hiring/candidates"],
    admin: ["/admin"],
    faculty: ["/outcomes"],
    reviewer: ["/review"],
};

// The account button at the right end of the header: your photo, opening your menu. Its drop-down code loads on
// demand (components/ui/lazy-dropdown-menu.tsx), so pages don't wait for it.
const UserMenu = ({ user }: { user: MenuUser }) => {
    const router = useRouter();
    // staff accounts (faculty, research reviewers) have no profile; reviewers see only their cases and settings
    const community = isCommunityRole(user.role);
    const showEvents = user.role !== "reviewer";
    const warm = () => warmRoutes(router, [...(community ? [`/u/${user.slug}`] : []), ...ROLE_ROUTES[user.role], ...(showEvents ? ["/events"] : []), "/settings"]);

    return (
        <LazyDropdownMenu contentProps={{ align: "end", sideOffset: 8, className: "w-64 rounded-xl p-1.5" }}
            onOpenChange={(open) => { if (open) warm(); }}
            trigger={
                <button type="button" className="flex h-9 shrink-0 items-center rounded-lg px-0.5 transition-colors hover:bg-accent">
                    <UserAvatar firstName={user.firstName} lastName={user.lastName} photoUrl={user.photoUrl} className="h-8 w-8" />
                    <span className="sr-only">Open your account menu</span>
                </button>
            }
            items={({ DropdownMenuItem: Item, DropdownMenuLabel: Label, DropdownMenuSeparator: Separator }) => <>
                <Label className="flex items-center gap-3 py-2 font-normal">
                    <UserAvatar firstName={user.firstName} lastName={user.lastName} photoUrl={user.photoUrl} className="h-10 w-10 text-sm" />
                    <span className="min-w-0">
                        <span className="block truncate font-semibold">{user.firstName} {user.lastName}</span>
                        <span className="block truncate text-xs text-muted-foreground">{ROLE_LABELS[user.role]}</span>
                    </span>
                </Label>
                <Separator />
                {community && (
                    <Item asChild><Link href={`/u/${user.slug}`} prefetch><UserRound className="h-4 w-4" aria-hidden="true" /> View profile</Link></Item>
                )}
                {user.role === "alumni" && (
                    <>
                        <Item asChild><Link href="/career" prefetch><Compass className="h-4 w-4" aria-hidden="true" /> My career</Link></Item>
                        <Item asChild><Link href="/plans" prefetch><Route className="h-4 w-4" aria-hidden="true" /> Development plans</Link></Item>
                        <Item asChild><Link href="/mentorship" prefetch><HeartHandshake className="h-4 w-4" aria-hidden="true" /> Mentorship</Link></Item>
                        <Item asChild><Link href="/tracer" prefetch><ClipboardList className="h-4 w-4" aria-hidden="true" /> Tracer survey</Link></Item>
                    </>
                )}
                {user.role === "employer" && (
                    <>
                        <Item asChild><Link href="/hiring" prefetch><LayoutDashboard className="h-4 w-4" aria-hidden="true" /> Hiring</Link></Item>
                        <Item asChild><Link href="/hiring/candidates" prefetch><UserSearch className="h-4 w-4" aria-hidden="true" /> Find candidates</Link></Item>
                    </>
                )}
                {showEvents && (
                    <Item asChild><Link href="/events" prefetch><CalendarDays className="h-4 w-4" aria-hidden="true" /> Events</Link></Item>
                )}
                <Item asChild><Link href="/settings" prefetch><Settings className="h-4 w-4" aria-hidden="true" /> Settings</Link></Item>
                {user.role === "admin" && (
                    <Item asChild><Link href="/admin" prefetch><ShieldCheck className="h-4 w-4" aria-hidden="true" /> Admin dashboard</Link></Item>
                )}
                <Separator />
                <form action={logoutAction}>
                    <Item asChild><button type="submit" className="w-full"><LogOut className="h-4 w-4" aria-hidden="true" /> Sign out</button></Item>
                </form>
            </>} />
    );
}

export default UserMenu;
