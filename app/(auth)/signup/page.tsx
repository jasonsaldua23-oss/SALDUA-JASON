import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import SignupForm from "@/components/auth/SignupForm";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { homePathFor } from "@/lib/auth/guards";
import { getCurrentUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Join" };

export default async function SignupPage() {
    const user = await getCurrentUser();
    if (user) redirect(homePathFor(user));

    return (
        <Card>
            <CardHeader>
                <h1 className="page-title">Join Skillbridge</h1>
                <CardDescription>Create your account. Career services verifies every member before they can post or apply.</CardDescription>
            </CardHeader>
            <CardContent>
                <SignupForm />
                <p className="mt-6 text-center text-sm text-muted-foreground">
                    Already on Skillbridge?{" "}
                    <Link href="/login" className="font-semibold text-primary underline-offset-2 hover:underline">Sign in</Link>
                </p>
            </CardContent>
        </Card>
    );
}
