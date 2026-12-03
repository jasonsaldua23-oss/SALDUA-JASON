import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import ChangePasswordForm from "@/components/auth/ChangePasswordForm";
import DeleteAccountForm from "@/components/auth/DeleteAccountForm";
import TwoFactorToggleForm from "@/components/auth/TwoFactorToggleForm";
import ThemeChoice from "@/components/theme/ThemeChoice";
import { Button } from "@/components/ui/button";
import MyDetailsForm from "@/components/profile/MyDetailsForm";
import ResearchConsentCard from "@/components/evaluation/ResearchConsentCard";
import ActionButton from "@/components/forms/ActionButton";
import { forgetDevicesAction } from "@/lib/actions/auth";
import { deviceToken } from "@/lib/auth/session";
import { countTrustedDevices, getTwoFactorPolicy, isTwoFactorRequiredForUser, trustedUntil } from "@/lib/auth/two-factor";
import { dayLabel } from "@/lib/relative-time";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAppUser } from "@/lib/auth/guards";
import { ROLE_LABELS, isCommunityRole } from "@/lib/constants";
import { setReadReceiptsAction } from "@/lib/actions/messaging";
import { ageOn, formatMobile } from "@/lib/personal";
import { getGraduateDetails } from "@/models/profile.model";

export const metadata: Metadata = { title: "Settings" };

const STATUS_LABEL = { active: "Verified", pending: "Waiting for verification", rejected: "Needs corrections", unverified_email: "Email not confirmed", onboarding: "Details not sent", suspended: "Suspended" } as const;

export default async function SettingsPage() {
    const user = await requireAppUser();
    const [details, trustedHere, trustedCount, twoFactorPolicy] = await Promise.all([
        user.role === "alumni" ? getGraduateDetails(user.id) : Promise.resolve(undefined),
        trustedUntil(user.id, deviceToken()),
        countTrustedDevices(user.id),
        getTwoFactorPolicy(),
    ]);
    const twoFactorActive = isTwoFactorRequiredForUser(user, twoFactorPolicy);

    return (
        <div className="mx-auto max-w-2xl space-y-4">
            <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
            <Card>
                <CardHeader>
                    <CardTitle>Account</CardTitle>
                </CardHeader>
                <CardContent>
                    <dl className="divide-y text-sm">
                        <div className="flex justify-between gap-4 py-2"><dt className="shrink-0 text-muted-foreground">Name</dt><dd className="min-w-0 text-right font-medium">{user.firstName} {user.lastName}</dd></div>
                        <div className="flex justify-between gap-4 py-2"><dt className="shrink-0 text-muted-foreground">Email</dt><dd className="min-w-0 break-all text-right font-medium">{user.email}</dd></div>
                        <div className="flex justify-between gap-4 py-2"><dt className="shrink-0 text-muted-foreground">Account type</dt><dd className="min-w-0 text-right font-medium">{ROLE_LABELS[user.role]}</dd></div>
                        <div className="flex justify-between gap-4 py-2"><dt className="shrink-0 text-muted-foreground">Status</dt><dd className="min-w-0 text-right font-medium">{STATUS_LABEL[user.status]}</dd></div>
                        {details && <div className="flex justify-between gap-4 py-2"><dt className="shrink-0 text-muted-foreground">Age</dt><dd className="min-w-0 text-right font-medium">{ageOn(details.birthDate)}</dd></div>}
                    </dl>
                </CardContent>
            </Card>
            {user.role === "alumni" && (
                <Card>
                    <CardHeader>
                        <CardTitle>Your details</CardTitle>
                        <CardDescription>Only you and career services see these. Your name and school are on your profile; career areas and places are under Career preferences there.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <MyDetailsForm saved={{
                            birthDate: details?.birthDate ?? "", mobile: details ? formatMobile(details.mobile) : "", location: details?.location ?? "",
                            employmentStatus: details?.employmentStatus ?? "", jobTitle: details?.jobTitle ?? "", employerName: details?.employerName ?? "",
                            careerGoal: details?.careerGoal ?? "",
                        }} />
                    </CardContent>
                </Card>
            )}
            {user.role === "alumni" && <ResearchConsentCard userId={user.id} />}
            {isCommunityRole(user.role) && (
                <Card>
                    <CardHeader>
                        <CardTitle>Messages</CardTitle>
                        <CardDescription>
                            With read receipts on, the people you message see &ldquo;Seen&rdquo; once you have read their message and &ldquo;typing…&rdquo; while you write.
                            Turning them off works both ways: you will not see theirs either.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-wrap items-center gap-3 text-sm">
                        <p>Read receipts and typing are <strong>{user.readReceipts ? "on" : "off"}</strong>.</p>
                        <ActionButton action={setReadReceiptsAction.bind(null, !user.readReceipts)} variant="outline" pendingText="Saving…">
                            {user.readReceipts ? "Turn them off" : "Turn them on"}
                        </ActionButton>
                    </CardContent>
                </Card>
            )}
            <Card>
                <CardHeader>
                    <CardTitle>Two-step sign-in</CardTitle>
                    <CardDescription>
                        On a device you have not trusted, Skillbridge emails you a 6-digit code after your password, and you need both to sign in.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                    <p>
                        Two-step sign-in is <strong>{twoFactorActive ? "on" : "off"}</strong>
                        {twoFactorPolicy === "required" && " (required for all accounts by career services)"}
                        {twoFactorPolicy === "off" && " (turned off site-wide by career services)"}
                        {twoFactorPolicy === "optional" && " for your account"}.
                    </p>
                    {twoFactorActive && (
                        <>
                            <p>
                                {trustedHere ? <>This device is trusted until <strong>{dayLabel(trustedHere)}</strong>.</> : "This device is not trusted, so it asks for a code each time you sign in."}
                                {" "}Trusted devices: <strong className="tabular">{trustedCount}</strong>.
                            </p>
                            {trustedCount > 0 && <ActionButton action={forgetDevicesAction} variant="outline" pendingText="Forgetting…">Forget all trusted devices</ActionButton>}
                        </>
                    )}
                    {twoFactorPolicy === "optional" && <TwoFactorToggleForm enabled={user.twoFactorEnabled} />}
                </CardContent>
            </Card>
            <Card>
                <CardHeader>
                    <CardTitle>Change password</CardTitle>
                    <CardDescription>You will stay signed in here and be signed out everywhere else.</CardDescription>
                </CardHeader>
                <CardContent className="max-w-md">
                    <ChangePasswordForm />
                </CardContent>
            </Card>
            <Card>
                <CardHeader>
                    <CardTitle>Appearance</CardTitle>
                    <CardDescription>Light is the default. Dark is easier on the eyes at night. This is kept in this browser only.</CardDescription>
                </CardHeader>
                <CardContent><ThemeChoice /></CardContent>
            </Card>
            <Card id="your-data" className="scroll-mt-20">
                <CardHeader>
                    <CardTitle>Your data</CardTitle>
                    <CardDescription>
                        Under the Data Privacy Act you can get a copy of everything Skillbridge keeps about you, and have it erased. See the{" "}
                        <Link href="/privacy" className="font-medium text-primary underline-offset-2 hover:underline">privacy notice</Link>.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                    <div className="flex flex-wrap items-center gap-3">
                        <Button asChild variant="outline">
                            <a href="/api/me/export" download><Download className="mr-1.5 h-4 w-4" aria-hidden="true" />Download my data</a>
                        </Button>
                        <span className="text-muted-foreground">One file (JSON) with your account, profile, posts, messages and more.</span>
                    </div>
                    <details className="rounded-xl border border-destructive/30 p-4">
                        <summary className="cursor-pointer font-semibold text-destructive">Delete my account</summary>
                        <div className="mt-3"><DeleteAccountForm role={user.role} /></div>
                    </details>
                </CardContent>
            </Card>
        </div>
    );
}
