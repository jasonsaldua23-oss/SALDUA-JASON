import Link from "next/link";
import { BadgeCheck, MessagesSquare, Route } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import SampleMatch from "@/components/brand/SampleMatch";

const points = [
    { icon: BadgeCheck, text: "Career services verifies every graduate and every employer." },
    { icon: Route, text: "Missing skills turn into a plan with reviewed courses and target dates." },
    { icon: MessagesSquare, text: "Find a mentor among graduates who have walked the same path." },
];

// Sign-in, sign-up and the steps around them. Phones: the form alone. Computers: the form on the left, and on the
// right a quiet panel showing what Skillbridge does, so the screen is not a small box in an empty page.
export default function AuthLayout({ children }: { children: React.ReactNode }) {
    return (
        <div className="grid flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <main id="main" className="flex flex-col px-4 py-6 sm:px-8 lg:px-12">
                <Logo className="self-center lg:self-start" />
                <div className="flex flex-1 items-start justify-center py-8 lg:items-center lg:py-12">
                    <div className="w-full max-w-md">{children}</div>
                </div>
                <p className="text-center text-xs text-muted-foreground lg:text-left">
                    <Link href="/privacy" className="underline-offset-2 hover:text-foreground hover:underline">Privacy notice</Link>
                    <span aria-hidden="true"> · </span>
                    <Link href="/jobs" className="underline-offset-2 hover:text-foreground hover:underline">Browse jobs without an account</Link>
                </p>
            </main>
            <aside aria-label="About Skillbridge" className="hidden border-l bg-card lg:flex lg:items-center lg:justify-center lg:px-12 lg:py-12">
                <div className="w-full max-w-md">
                    <p className="text-2xl font-semibold leading-tight tracking-[-0.02em]">Know why a job fits you before you apply.</p>
                    <p className="mt-2 text-[0.9375rem] text-muted-foreground">
                        Skillbridge matches graduates of every program with jobs, and shows the reasons behind each match.
                    </p>
                    <SampleMatch className="mt-8" />
                    <ul className="mt-8 space-y-3">
                        {points.map(({ icon: Icon, text }) => (
                            <li key={text} className="flex gap-3 text-sm text-muted-foreground">
                                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />{text}
                            </li>
                        ))}
                    </ul>
                </div>
            </aside>
        </div>
    );
}
