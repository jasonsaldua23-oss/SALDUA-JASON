"use client";
import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

type Phase = "idle" | "loading" | "done";

// A thin bar along the top that starts the moment a link is clicked and finishes when the new page is on screen,
// so every click answers straight away even while the page is still on its way.
const NavigationProgress = () => {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const [phase, setPhase] = useState<Phase>("idle");

    // the address changed: the new page is showing
    useEffect(() => {
        setPhase((current) => (current === "loading" ? "done" : current));
        const timer = setTimeout(() => setPhase("idle"), 350);
        return () => clearTimeout(timer);
    }, [pathname, searchParams]);

    useEffect(() => {
        const onClick = (event: MouseEvent) => {
            if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            const link = (event.target as Element | null)?.closest?.("a");
            if (!link || !link.href || link.target === "_blank" || link.hasAttribute("download")) return;
            const url = new URL(link.href, window.location.href);
            if (url.origin !== window.location.origin) return;
            if (url.pathname === window.location.pathname && url.search === window.location.search) return;   // same page or a #section link
            setPhase("loading");
        };
        const onBack = () => setPhase("loading");
        document.addEventListener("click", onClick);
        window.addEventListener("popstate", onBack);
        return () => {
            document.removeEventListener("click", onClick);
            window.removeEventListener("popstate", onBack);
        };
    }, []);

    // never leave the bar hanging if a navigation is cancelled
    useEffect(() => {
        if (phase !== "loading") return;
        const timer = setTimeout(() => setPhase("done"), 15_000);
        return () => clearTimeout(timer);
    }, [phase]);

    return (
        <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px]">
            <div className={cn(
                "h-full bg-gold shadow-[0_0_6px_hsl(var(--gold))]",
                phase === "idle" && "w-0 opacity-0",
                phase === "loading" && "w-[85%] opacity-100 transition-[width] [transition-duration:2500ms] ease-out",
                phase === "done" && "w-full opacity-0 transition-[width,opacity] duration-300",
            )} />
        </div>
    );
}

export default NavigationProgress;
