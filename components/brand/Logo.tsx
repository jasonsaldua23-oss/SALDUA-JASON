import Link from "next/link";
import { cn } from "@/lib/utils";

// Skillbridge mark: a bridge arch over a gold deck on a forest-green tile
export const LogoMark = ({ className }: { className?: string }) => (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("h-8 w-8 shrink-0", className)}>
        <rect width="32" height="32" rx="9" fill="#047857" />
        <path d="M6.5 21.5c2.6-7.2 5.6-10.8 9.5-10.8s6.9 3.6 9.5 10.8" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M11.4 15.2v6.3M16 10.7v10.8M20.6 15.2v6.3" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity=".85" />
        <path d="M4.5 21.5h23" stroke="#e0b13f" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
);

export const Logo = ({ href = "/", showWordmark = true, className }: { href?: string, showWordmark?: boolean, className?: string }) => (
    <Link href={href} className={cn("flex items-center gap-2 rounded-md", className)} aria-label="Skillbridge home">
        <LogoMark />
        {showWordmark && <span className="text-lg font-bold tracking-tight text-foreground">Skillbridge</span>}
    </Link>
);
