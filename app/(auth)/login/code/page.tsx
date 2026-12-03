import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import SignInCodeForm from "@/components/auth/SignInCodeForm";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { homePathFor } from "@/lib/auth/guards";
import { SIGN_IN_CODE_MINUTES, TRUSTED_DEVICE_DAYS } from "@/lib/auth/policy";
import { getCurrentUser, signInToken } from "@/lib/auth/session";
import { findSignInChallenge } from "@/lib/auth/two-factor";
import { smtpConfigured } from "@/lib/mail";
import { findUserById } from "@/models/user.model";

export const metadata: Metadata = { title: "Enter your sign-in code" };
export const dynamic = "force-dynamic";

// step 2 of signing in on a device that is not trusted (step 1, the password, is /login)
export default async function SignInCodePage() {
    const signedIn = await getCurrentUser();
    if (signedIn) redirect(homePathFor(signedIn));

    const challenge = await findSignInChallenge(signInToken());
    const user = challenge && (await findUserById(challenge.userId));
    if (!user) redirect("/login?code=expired");

    return (
        <Card>
            <CardHeader>
                <h1 className="page-title">Enter your sign-in code</h1>
                <CardDescription>
                    For your security, we emailed a 6-digit code to <strong className="text-foreground">{user.email}</strong>.
                    It works for {SIGN_IN_CODE_MINUTES} minutes.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <SignInCodeForm trustDays={TRUSTED_DEVICE_DAYS} />
                {!smtpConfigured() && (
                    <p className="mt-4 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
                        This copy of Skillbridge has no email server, so the email is in the{" "}
                        <Link href="/dev/mailbox" className="font-semibold text-primary underline-offset-2 hover:underline">local inbox</Link>.
                    </p>
                )}
                <p className="mt-6 text-center text-sm text-muted-foreground">
                    <Link href="/login" className="font-semibold text-primary underline-offset-2 hover:underline">Sign in with a different account</Link>
                </p>
            </CardContent>
        </Card>
    );
}
