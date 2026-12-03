import Link from "next/link";
import { Search } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import NavLinks from "./NavLinks";

// The members' header, for a guest: the preview sections, then Sign in and Join where the account menu would be.
const GuestNav = () => (
    <>
        <header className="sticky top-0 z-40 border-b bg-card">
            <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 lg:px-6">
                <div className="flex shrink-0 items-center gap-2 lg:mr-6">
                    <Logo href="/" />
                    <span className="hidden rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground xl:inline-block">Preview</span>
                </div>
                <nav aria-label="Main"
                    className="fixed inset-x-0 bottom-0 z-40 border-t bg-card px-1 pb-[env(safe-area-inset-bottom)] lg:static lg:flex-1 lg:border-0 lg:px-0 lg:pb-0">
                    <NavLinks role="guest" />
                </nav>
                <div className="ml-auto flex shrink-0 items-center gap-1 lg:ml-0">
                    <Link href="/search" title="Search"
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
                        <Search className="h-[1.125rem] w-[1.125rem]" aria-hidden="true" />
                        <span className="sr-only">Search</span>
                    </Link>
                    <Button asChild variant="ghost" size="sm" className="px-2.5 sm:px-3"><Link href="/login">Sign in</Link></Button>
                    <Button asChild size="sm" className="px-3"><Link href="/signup">Join<span className="hidden sm:inline">&nbsp;Skillbridge</span></Link></Button>
                </div>
            </div>
        </header>
        <div className="mx-auto w-full max-w-6xl px-4 pt-4 lg:px-6">
            <div role="note" className="rounded-xl border border-primary/20 bg-secondary/60">
                <p className="px-4 py-2.5 text-sm">
                    <span className="font-semibold">You are previewing Skillbridge.</span>{" "}
                    <span className="text-muted-foreground">Look around freely. To post, comment, apply or connect, </span>
                    <Link href="/signup" className="font-semibold text-primary underline-offset-2 hover:underline">create a free account</Link>
                    <span className="text-muted-foreground"> or </span>
                    <Link href="/login" className="font-semibold text-primary underline-offset-2 hover:underline">sign in</Link>.
                </p>
            </div>
        </div>
    </>
);

export default GuestNav;
