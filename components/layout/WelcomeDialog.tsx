"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BriefcaseBusiness, ChevronRight, Clock, LayoutDashboard, SquarePen, UserSearch, Users, type LucideIcon } from "lucide-react";
import { LogoMark } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { dismissWelcomeAction } from "@/lib/actions/onboarding";

type Step = { href: string, icon: LucideIcon, title: string, body: string };

const stepsFor = (role: "alumni" | "employer", slug: string): Step[] => role === "employer"
    ? [
        { href: `/u/${slug}`, icon: SquarePen, title: "Set up your organization's profile", body: "Graduates look here before they apply." },
        { href: "/hiring", icon: LayoutDashboard, title: "Open your hiring dashboard", body: "Post jobs once you are verified, and follow every applicant." },
        { href: "/hiring/candidates", icon: UserSearch, title: "Find candidates", body: "Graduates who are open to opportunities, ranked by fit." },
    ]
    : [
        { href: `/u/${slug}`, icon: SquarePen, title: "Complete your profile", body: "Add your skills, licences and work history so your job matches are accurate." },
        { href: "/jobs", icon: BriefcaseBusiness, title: "See jobs matched to you", body: "Every job shows why it fits you and what is missing." },
        { href: "/network", icon: Users, title: "Find fellow graduates", body: "Connect with people from your program and ask a mentor for advice." },
    ];

// Shown once, the first time someone who joined through the sign-up form arrives in the app.
// It is marked as seen as soon as it opens, so it never comes back, even if they leave through one of its links.
const WelcomeDialog = ({ firstName, role, slug, verified }: { firstName: string, role: "alumni" | "employer", slug: string, verified: boolean }) => {
    const [open, setOpen] = useState(true);
    const dismissRef = useRef<Promise<void> | null>(null);
    useEffect(() => {
        dismissRef.current = dismissWelcomeAction();
        // arriving from the long sign-up form can keep its scroll position; start at the top of the home page
        window.scrollTo(0, 0);
    }, []);
    const close = async () => {
        try { await dismissRef.current; } catch {}
        setOpen(false);
    };

    return (
        <Dialog open={open} onOpenChange={(next) => { if (!next) void close(); else setOpen(true); }}>
            <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-[calc(100%-2rem)] overflow-y-auto rounded-2xl sm:max-w-lg">
                <DialogHeader className="items-center text-center sm:items-center sm:text-center">
                    <LogoMark className="mb-2 h-12 w-12" />
                    <DialogTitle className="text-2xl">Welcome to Skillbridge, {firstName}!</DialogTitle>
                    <DialogDescription>
                        {role === "employer"
                            ? "Your account is ready. Here is how to start finding the right graduates."
                            : "Your account is ready. Here is how to make the most of it."}
                    </DialogDescription>
                </DialogHeader>

                {!verified && (
                    <p className="flex items-start gap-2 rounded-xl border border-gold/50 bg-gold/10 px-3 py-2.5 text-sm">
                        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-unknown" aria-hidden="true" />
                        <span>
                            Career services is checking your details, usually within two working days. Until then you can look around and
                            build your profile; we will email you when you can {role === "employer" ? "post jobs" : "post, message and apply"}.
                        </span>
                    </p>
                )}

                <ul className="divide-y rounded-xl border">
                    {stepsFor(role, slug).map(({ href, icon: Icon, title, body }) => (
                        <li key={href}>
                            <Link href={href} onClick={() => setOpen(false)} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent">
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
                                    <Icon className="h-[1.125rem] w-[1.125rem]" aria-hidden="true" />
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-sm font-semibold">{title}</span>
                                    <span className="block text-xs text-muted-foreground">{body}</span>
                                </span>
                                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                            </Link>
                        </li>
                    ))}
                </ul>

                <Button type="button" size="lg" onClick={() => { void close(); }}>Start exploring</Button>
            </DialogContent>
        </Dialog>
    );
}

export default WelcomeDialog;
