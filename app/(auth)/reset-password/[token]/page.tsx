import type { Metadata } from "next";
import Link from "next/link";
import { LinkIcon } from "lucide-react";
import ResetPasswordForm from "@/components/auth/ResetPasswordForm";
import EmptyState from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { isEmailTokenValid } from "@/models/emailToken.model";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage({ params }: { params: { token: string } }) {
    if (!(await isEmailTokenValid(params.token, "reset_password"))) {
        return (
            <Card>
                <h1 className="sr-only">Reset link not working</h1>
                <EmptyState icon={LinkIcon} title="This link no longer works"
                    action={<Button asChild><Link href="/forgot-password">Ask for a new link</Link></Button>}>
                    Reset links work once and for 60 minutes. Ask for a new one and use the latest email.
                </EmptyState>
            </Card>
        );
    }

    return (
        <Card>
            <CardHeader>
                <h1 className="page-title">Choose a new password</h1>
                <CardDescription>You will be signed out on every device and can then sign in with the new password.</CardDescription>
            </CardHeader>
            <CardContent>
                <ResetPasswordForm token={params.token} />
            </CardContent>
        </Card>
    );
}
