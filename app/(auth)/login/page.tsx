import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import LoginForm from "@/components/auth/LoginForm";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { homePathFor } from "@/lib/auth/guards";
import { getCurrentUser } from "@/lib/auth/session";
import { safeNextPath } from "@/lib/forms";

export const metadata: Metadata = { title: "Sign in" };

const NOTICES: Record<string, string> = {
    reset: "Your password was changed. Sign in with the new one.",
    verified: "Email confirmed. Sign in to continue.",
    codeExpired: "That sign-in code can no longer be used. Sign in again to get a new code.",
};

export default async function LoginPage({ searchParams }: { searchParams: { next?: string, reset?: string, verified?: string, code?: string } }) {
    const user = await getCurrentUser();
    if (user) redirect(homePathFor(user));

    const notice = searchParams.reset ? NOTICES.reset : searchParams.verified ? NOTICES.verified
        : searchParams.code === "expired" ? NOTICES.codeExpired : undefined;
    const next = searchParams.next ? safeNextPath(searchParams.next) : undefined;

    return (
        <Card>
            <CardHeader>
                <h1 className="page-title">Sign in</h1>
                <CardDescription>Stay connected with fellow graduates and the jobs that fit you.</CardDescription>
            </CardHeader>
            <CardContent>
                <LoginForm next={next} notice={notice} />
                <p className="mt-6 text-center text-sm text-muted-foreground">
                    New to Skillbridge?{" "}
                    <Link href="/signup" className="font-semibold text-primary underline-offset-2 hover:underline">Join now</Link>
                </p>
            </CardContent>
        </Card>
    );
}
