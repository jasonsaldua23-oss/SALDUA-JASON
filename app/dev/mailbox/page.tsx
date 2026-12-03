import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Inbox } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import EmptyState from "@/components/EmptyState";
import { Card } from "@/components/ui/card";
import { getCurrentUser, signInToken } from "@/lib/auth/session";
import { findSignInChallenge } from "@/lib/auth/two-factor";
import { findUserById } from "@/models/user.model";
import { appUrl, listOutbox, smtpConfigured } from "@/lib/mail";
import { mailboxMode } from "@/lib/mailbox";

export const metadata: Metadata = { title: "Local inbox" };
export const dynamic = "force-dynamic";

// links to this app open relative to wherever it is running (any port), others open safely as http(s)
const safeEmailHref = (raw: string): { href: string, external: boolean } | null => {
    try {
        const parsed = new URL(raw);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
        const appOrigin = new URL(appUrl()).origin;
        if (parsed.origin === appOrigin && parsed.pathname.startsWith("/") && !parsed.pathname.startsWith("//")) {
            return { href: `${parsed.pathname}${parsed.search}${parsed.hash}` || "/", external: false };
        }
        return { href: parsed.href, external: true };
    } catch {
        return null;
    }
};

const EmailBody = ({ text }: { text: string }) => (
    <p className="whitespace-pre-wrap break-words text-sm">
        {text.split(/(https?:\/\/\S+)/g).map((part, i) => {
            if (!/^https?:\/\//.test(part)) return part;
            const link = safeEmailHref(part);
            if (!link) return part;
            return (
                <a key={i} href={link.href} {...(link.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                    className="font-medium text-primary underline underline-offset-2">{part}</a>
            );
        })}
    </p>
);

export default async function MailboxPage() {
    const user = await getCurrentUser();
    // someone between the password and the emailed sign-in code
    const challenge = user ? undefined : await findSignInChallenge(signInToken());
    const signingIn = challenge ? (await findUserById(challenge.userId)) ?? null : null;
    const mode = signingIn ? mailboxMode(signingIn, { signingIn: true }) : mailboxMode(user);
    if (mode === "none") notFound();

    const emails = await listOutbox(mode === "own" ? (user ?? signingIn)!.email : undefined);

    return (
        <>
            <header className="border-b bg-card">
                <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4">
                    <Logo href="/" />
                    {user?.role === "admin" ? (
                        <Link href="/admin" className="text-sm font-semibold text-primary underline-offset-2 hover:underline">
                            Back to admin
                        </Link>
                    ) : !user && (
                        <Link href={signingIn ? "/login/code" : "/login"} className="text-sm font-semibold text-primary underline-offset-2 hover:underline">
                            {signingIn ? "Back to your sign-in code" : "Sign in"}
                        </Link>
                    )}
                </div>
            </header>
            <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
                <h1 className="text-2xl font-bold tracking-tight">{smtpConfigured() ? "Sent emails" : "Local inbox"}</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                    {smtpConfigured()
                        ? "A record of every email Skillbridge has sent."
                        : mode === "all"
                            ? "Email is not connected on this computer, so every message Skillbridge sends is kept here instead."
                            : "Email is not connected on this computer, so your messages are kept here instead."}
                </p>

                {emails.length === 0 ? (
                    <Card className="mt-6">
                        <EmptyState icon={Inbox} title="No emails yet">Messages appear here as soon as Skillbridge sends them.</EmptyState>
                    </Card>
                ) : (
                    <ul className="mt-6 space-y-3">
                        {emails.map((email) => (
                            <li key={email.id}>
                                <Card className="p-4">
                                    <article aria-label={email.subject}>
                                        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                                            <h2 className="font-semibold">{email.subject}</h2>
                                            <time dateTime={email.createdAt} className="text-xs text-muted-foreground">
                                                {new Date(email.createdAt).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" })}
                                            </time>
                                        </div>
                                        <p className="mb-3 text-xs text-muted-foreground">
                                            To {email.toEmail}
                                            {email.sentAt && " · delivered"}
                                            {email.error && <span className="text-destructive"> · not delivered: {email.error}</span>}
                                        </p>
                                        <EmailBody text={email.bodyText} />
                                    </article>
                                </Card>
                            </li>
                        ))}
                    </ul>
                )}
            </main>
        </>
    );
}
