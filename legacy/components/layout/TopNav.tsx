import Link from "next/link";
import { Search } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { cn } from "@/lib/utils";
import type { IUser } from "@/models/user.model";
import NavLinks from "./NavLinks";
import UserMenu from "./UserMenu";

// a coloured strip and a label tell each role which Skillbridge they are in
const ROLE_LOOK = {
    alumni: { strip: "border-t-primary", label: "Alumni", pill: "bg-primary/10 text-primary" },
    employer: { strip: "border-t-gold", label: "Employer", pill: "bg-gold/15 text-[#7a5a10]" },
    admin: { strip: "border-t-foreground", label: "Career services", pill: "bg-foreground text-background" },
} as const;

const TopNav = ({ user, photoUrl, badges }: { user: IUser, photoUrl: string | null, badges: Record<string, number> }) => {
    const look = ROLE_LOOK[user.role];
    return (
        <header className={cn("sticky top-0 z-40 border-b border-t-[3px] bg-card", look.strip)}>
            <nav aria-label="Main" className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-3 sm:px-4">
                <Logo href="/feed" showWordmark={false} />
                <span className={cn("hidden shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold lg:inline-block", look.pill)}>{look.label}</span>
                <form action="/search" role="search" className="hidden flex-1 sm:block sm:max-w-xs">
                    <label htmlFor="global-search" className="sr-only">Search people, jobs and posts</label>
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                        <input
                            id="global-search"
                            name="q"
                            type="search"
                            placeholder="Search people, jobs, posts"
                            className="h-9 w-full rounded-md border border-transparent bg-muted pl-9 pr-3 text-sm placeholder:text-muted-foreground focus:border-input focus:bg-card"
                        />
                    </div>
                </form>
                <Link href="/search" className="flex h-14 w-9 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground sm:hidden">
                    <Search className="h-5 w-5" aria-hidden="true" />
                    <span className="sr-only">Search</span>
                </Link>
                <div className="ml-auto flex items-center">
                    <NavLinks role={user.role} badges={badges} />
                    <UserMenu user={{ firstName: user.firstName, lastName: user.lastName, role: user.role, slug: user.slug, photoUrl }} />
                </div>
            </nav>
        </header>
    );
}

export default TopNav;
