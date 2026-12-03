import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { logoutAction } from "@/lib/actions/auth";
import { getCurrentUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

// Setting up an account after sign-up: a full-width page (not the narrow sign-in card), with who is signed in and a
// way out at the top, because the rest of the app stays closed until the details are sent.
export default async function SetupLayout({ children }: { children: React.ReactNode }) {
    const user = await getCurrentUser();

    return (
        <>
            <header className="border-b bg-card">
                <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
                    <Logo />
                    <div className="ml-auto flex min-w-0 items-center gap-2">
                        {user && (
                            <p className="hidden min-w-0 truncate text-sm text-muted-foreground md:block">
                                Signed in as <span className="font-medium text-foreground">{user.email}</span>
                            </p>
                        )}
                        <form action={logoutAction}>
                            <Button type="submit" variant="ghost" size="sm">Sign out</Button>
                        </form>
                    </div>
                </div>
            </header>
            <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-8 sm:px-6 lg:pt-12">{children}</main>
        </>
    );
}
