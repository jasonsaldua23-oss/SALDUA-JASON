import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BriefcaseBusiness } from "lucide-react";
import JoinInviteForm from "@/components/auth/JoinInviteForm";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { homePathFor } from "@/lib/auth/guards";
import { getCurrentUser } from "@/lib/auth/session";
import { findUsableInvite } from "@/models/invite.model";

export const metadata: Metadata = { title: "Join as an employer" };

// the link in an employer invitation from career services
export default async function JoinFromInvitePage({ params }: { params: { token: string } }) {
    const user = await getCurrentUser();
    if (user) redirect(homePathFor(user));
    const invite = await findUsableInvite(params.token);

    if (!invite) {
        return (
            <Card>
                <CardHeader>
                    <h1 className="page-title">This invitation link no longer works</h1>
                    <CardDescription>It may have expired after 14 days, been used already, or been replaced by a newer email. Ask career services for a new link.</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-2">
                    <Button asChild><Link href="/login">Sign in</Link></Button>
                    <Button asChild variant="outline"><Link href="/signup">Join without an invitation</Link></Button>
                </CardContent>
            </Card>
        );
    }

    return (
        <Card>
            <CardHeader>
                <p className="flex items-center gap-2 text-sm font-medium text-primary"><BriefcaseBusiness className="h-4 w-4" aria-hidden="true" />Employer invitation</p>
                <h1 className="page-title">Welcome, {invite.orgName}</h1>
                <CardDescription>
                    {invite.inviterName ? `${invite.inviterName} of career services` : "Career services"} invited you to post jobs on Skillbridge. Create your account,
                    then add your organization&apos;s details: your account is ready as soon as they are in.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <JoinInviteForm token={params.token} email={invite.email} />
                <p className="mt-6 text-center text-sm text-muted-foreground">
                    Already on Skillbridge? <Link href="/login" className="font-semibold text-primary underline-offset-2 hover:underline">Sign in</Link>
                </p>
            </CardContent>
        </Card>
    );
}
