"use client";
import { createContext, useCallback, useContext, useState } from "react";
import Link from "next/link";
import { LogoMark } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { isGuestPath } from "@/lib/auth/preview";

type Prompt = { open: boolean, next: string, reason: string };

const GuestContext = createContext<{ guest: boolean, askToSignIn: (reason?: string, next?: string) => void }>({
    guest: false,
    askToSignIn: () => {},
});

// true on the preview pages when nobody is signed in
export const useGuest = () => useContext(GuestContext);

const here = () => `${window.location.pathname}${window.location.search}`;

// what the person was trying to do, from where a link leads
const reasonForPath = (pathname: string) => {
    if (/^\/jobs\/\d+\/apply$/.test(pathname)) return "apply for this job";
    if (pathname.startsWith("/u/")) return "see graduates' profiles";
    if (pathname.startsWith("/network") || pathname.startsWith("/alumni")) return "find and connect with graduates";
    if (pathname.startsWith("/messaging")) return "send messages";
    if (pathname.startsWith("/search")) return "search people, jobs and posts";
    if (pathname.startsWith("/mentorship")) return "find a mentor";
    if (pathname === "/jobs/saved") return "save jobs";
    if (pathname === "/applications") return "track your applications";
    return undefined;
}

// buttons and links that do something for a member; a guest gets the sign-in prompt instead
const CONTROLS = "a[href], button, [role=button], [role=menuitem], [role=switch], [role=tab], input[type=submit], input[type=button]";

/**
 * Lets guests look around the preview pages while keeping every member-only action behind an account.
 * A click on anything that would act (react, comment, apply, save, report, follow a link to a members' page) is stopped,
 * and a "Join or sign in" prompt opens instead. Allowed: links to other preview pages and outside websites, the job
 * search form (method="get"), and anything inside an element marked data-guest-ok.
 * The prompt itself sits outside the gate, so its own buttons work.
 */
export const SignInPromptProvider = ({ children }: { children: React.ReactNode }) => {
    // closing keeps the text, so it does not change while the prompt fades out
    const [prompt, setPrompt] = useState<Prompt>({ open: false, next: "/feed", reason: "" });
    const close = () => setPrompt((current) => ({ ...current, open: false }));

    const askToSignIn = useCallback((reason?: string, next?: string) => {
        setPrompt({ open: true, next: next ?? here(), reason: reason ?? "post, comment, apply for jobs and connect with graduates" });
    }, []);

    // the control a guest event is aimed at, or null when the event can go ahead
    const blockedControl = (target: EventTarget | null) => {
        if (!(target instanceof Element) || target.closest("[data-guest-ok]")) return null;
        const control = target.closest(CONTROLS);
        if (!control) return null;
        if (control instanceof HTMLAnchorElement) {
            const url = new URL(control.href, window.location.href);
            if (url.origin !== window.location.origin || isGuestPath(url.pathname) || url.pathname.startsWith("/api/files/")) return null;
            return control;
        }
        // searching jobs only reads
        if (control.closest("form[method=get]")) return null;
        return control;
    }

    const reasonFor = (control: Element) => {
        const marked = control.closest("[data-guest-reason]")?.getAttribute("data-guest-reason");
        if (marked) return { reason: marked };
        if (control instanceof HTMLAnchorElement) {
            const url = new URL(control.href, window.location.href);
            return { reason: reasonForPath(url.pathname), next: `${url.pathname}${url.search}` };
        }
        return { reason: undefined };
    }

    const onClick = (event: React.MouseEvent) => {
        const control = blockedControl(event.target);
        if (!control) return;
        event.preventDefault();
        event.stopPropagation();
        const { reason, next } = reasonFor(control);
        askToSignIn(reason, next);
    }

    // menus and pickers open on pointer down, before the click: stop them too (the click then shows the prompt)
    const onPointerDown = (event: React.PointerEvent) => {
        if (!blockedControl(event.target)) return;
        event.preventDefault();
        event.stopPropagation();
    }

    const onKeyDown = (event: React.KeyboardEvent) => {
        if (!["Enter", " ", "ArrowDown", "ArrowUp"].includes(event.key)) return;
        const control = blockedControl(event.target);
        if (!control) return;
        event.preventDefault();
        event.stopPropagation();
        if (event.key === "Enter" || event.key === " ") {
            const { reason, next } = reasonFor(control);
            askToSignIn(reason, next);
        }
    }

    const onSubmit = (event: React.FormEvent) => {
        const form = event.target as HTMLFormElement;
        if (form.method === "get" || form.closest("[data-guest-ok]")) return;
        event.preventDefault();
        event.stopPropagation();
        askToSignIn();
    }

    const loginHref = `/login?next=${encodeURIComponent(prompt.next)}`;

    return (
        <GuestContext.Provider value={{ guest: true, askToSignIn }}>
            <div className="contents" onClickCapture={onClick} onPointerDownCapture={onPointerDown} onKeyDownCapture={onKeyDown} onSubmitCapture={onSubmit}>
                {children}
            </div>
            <Dialog open={prompt.open} onOpenChange={(open) => { if (!open) close(); }}>
                <DialogContent className="max-w-[calc(100%-2rem)] rounded-2xl sm:max-w-md">
                    <DialogHeader className="items-center text-center sm:items-center sm:text-center">
                        <LogoMark className="mb-2 h-11 w-11" />
                        <DialogTitle className="text-xl">Join Skillbridge to continue</DialogTitle>
                        <DialogDescription>
                            You are looking around as a guest. Create a free account or sign in to {prompt.reason}.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-2">
                        <Button asChild size="lg"><Link href="/signup" onClick={close}>Create an account</Link></Button>
                        <Button asChild size="lg" variant="outline"><Link href={loginHref} onClick={close}>Sign in</Link></Button>
                        <Button type="button" variant="ghost" onClick={close}>Keep looking around</Button>
                    </div>
                </DialogContent>
            </Dialog>
        </GuestContext.Provider>
    );
}
