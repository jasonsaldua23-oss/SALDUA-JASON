import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MailCheck } from "lucide-react";
import ResendVerificationForm from "@/components/auth/ResendVerificationForm";
import SignOutLink from "@/components/auth/SignOutLink";
import FormMessage from "@/components/forms/FormMessage";
import { Card, CardContent } from "@/components/ui/card";
import { homePathFor, requireUser } from "@/lib/auth/guards";
import { mailboxOpenTo } from "@/lib/mailbox";

export const metadata: Metadata = { title: "Confirm your email" };

export default async function VerifyEmailPage({ searchParams }: { searchParams: { invalid?: string } }) {
    const user = await requireUser();
    if (user.status !== "unverified_email") redirect(homePathFor(user));

    return (
        <Card>
            <CardContent className="pt-8 text-center">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-secondary text-primary">
                    <MailCheck className="h-6 w-6" aria-hidden="true" />
                </div>
                <h1 className="page-title">Check your email</h1>
                <p className="mt-2 text-sm text-muted-foreground">
                    We sent a link to <strong className="text-foreground">{user.email}</strong>. Open it to confirm this address.
                </p>
                {searchParams.invalid && (
                    <FormMessage className="mt-4 text-left" message="That link has expired or was already used. Send yourself a new one below." />
                )}
                {mailboxOpenTo(user) && (
                    <p className="mt-4 rounded-md bg-muted px-3 py-2 text-sm">
                        Email is not connected on this computer, so messages stay in the{" "}
                        <Link href="/dev/mailbox" className="font-semibold text-primary underline-offset-2 hover:underline">local inbox</Link>.
                    </p>
                )}
                <div className="mt-6">
                    <ResendVerificationForm />
                </div>
                <SignOutLink label="Use a different account" />
            </CardContent>
        </Card>
    );
}
