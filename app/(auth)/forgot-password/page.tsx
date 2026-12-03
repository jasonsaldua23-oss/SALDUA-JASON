import type { Metadata } from "next";
import Link from "next/link";
import ForgotPasswordForm from "@/components/auth/ForgotPasswordForm";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { smtpConfigured } from "@/lib/mail";
import { mailboxOpenTo } from "@/lib/mailbox";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
    return (
        <Card>
            <CardHeader>
                <h1 className="page-title">Forgot your password?</h1>
                <CardDescription>Enter the email you use for Skillbridge and we will send you a link to choose a new password.</CardDescription>
            </CardHeader>
            <CardContent>
                <ForgotPasswordForm />
                {!smtpConfigured() && (
                    <p className="mt-4 rounded-md bg-muted px-3 py-2 text-sm">
                        Email is not connected on this computer.{" "}
                        {mailboxOpenTo(null)
                            ? <>Open the <Link href="/dev/mailbox" className="font-semibold text-primary underline-offset-2 hover:underline">local inbox</Link> to find the link.</>
                            : "Career services can open the reset email for you from the admin area."}
                    </p>
                )}
                <p className="mt-6 text-center text-sm">
                    <Link href="/login" className="font-semibold text-primary underline-offset-2 hover:underline">Back to sign in</Link>
                </p>
            </CardContent>
        </Card>
    );
}
