import Link from "next/link";
import { Search } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import type { IUser } from "@/models/user.model";
import { homePathFor } from "@/lib/auth/home";
import { isCommunityRole } from "@/lib/constants";
import NavLinks from "./NavLinks";
import UserMenu from "./UserMenu";

// a quiet label tells each role which Skillbridge they are in
const ROLE_LABEL = { alumni: "Graduate", employer: "Employer", admin: "Admin", faculty: "Faculty", reviewer: "Reviewer" } as const;

// A plain white header: logo, sections, then search and the account menu at the right.
// On phones the sections move to a white tab bar along the bottom, within reach of the thumb.
const AppNav = ({ user, photoUrl, badges }: { user: IUser, photoUrl: string | null, badges: Record<string, number> }) => {
    const menuUser = { firstName: user.firstName, lastName: user.lastName, role: user.role, slug: user.slug, photoUrl };
    return (
        <header className="sticky top-0 z-40 border-b bg-card">
            <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 lg:px-6">
                <div className="flex shrink-0 items-center gap-2 lg:mr-6">
                    <Logo href={homePathFor(user)} />
                    <span className="hidden rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground xl:inline-block">{ROLE_LABEL[user.role]}</span>
                </div>
                <nav aria-label="Main"
                    className="fixed inset-x-0 bottom-0 z-40 border-t bg-card px-1 pb-[env(safe-area-inset-bottom)] lg:static lg:flex-1 lg:border-0 lg:px-0 lg:pb-0">
                    <NavLinks role={user.role} badges={badges} />
                </nav>
                <div className="ml-auto flex shrink-0 items-center gap-1 lg:ml-0">
                    {/* staff accounts (faculty, reviewers) do not search the community */}
                    {isCommunityRole(user.role) && (
                        <Link href="/search" prefetch title="Search"
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
                            <Search className="h-[1.125rem] w-[1.125rem]" aria-hidden="true" />
                            <span className="sr-only">Search</span>
                        </Link>
                    )}
                    <UserMenu user={menuUser} />
                </div>
            </div>
        </header>
    );
}

export default AppNav;
