import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Clock, TriangleAlert } from "lucide-react";
import SignOutLink from "@/components/auth/SignOutLink";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { homePathFor, requireUser } from "@/lib/auth/guards";
import { ageOn, formatMobile } from "@/lib/personal";
import { getAlumniDetails, getCareerPreferences, getEmployerDetails, getGraduateDetails } from "@/models/profile.model";

export const metadata: Metadata = { title: "Verification status" };

const Detail = ({ label, value }: { label: string, value?: string | number }) =>
    value ? <div className="flex justify-between gap-4 py-2"><dt className="text-muted-foreground">{label}</dt><dd className="text-right font-medium">{value}</dd></div> : null;

export default async function PendingPage() {
    const user = await requireUser();
    if (user.status !== "pending" && user.status !== "rejected") redirect(homePathFor(user));

    const rejected = user.status === "rejected";
    const [alumni, employer, personal, prefs] = await Promise.all([
        user.role === "alumni" ? getAlumniDetails(user.id) : Promise.resolve(undefined),
        user.role === "employer" ? getEmployerDetails(user.id) : Promise.resolve(undefined),
        user.role === "alumni" ? getGraduateDetails(user.id) : Promise.resolve(undefined),
        user.role === "alumni" ? getCareerPreferences(user.id) : Promise.resolve({ careerAreas: [] as string[], regions: [] as string[] }),
    ]);
    const areas = prefs.careerAreas;

    return (
        <Card>
            <CardContent className="pt-8">
                <div className="text-center">
                    <div className={`mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl ${rejected ? "bg-unmet/10 text-unmet" : "bg-gold/15 text-unknown"}`}>
                        {rejected ? <TriangleAlert className="h-6 w-6" aria-hidden="true" /> : <Clock className="h-6 w-6" aria-hidden="true" />}
                    </div>
                    <h1 className="page-title">{rejected ? "Please check your details" : "Waiting for verification"}</h1>
                    <p className="mt-2 text-sm text-muted-foreground">
                        {rejected
                            ? "Career services could not verify your account with the details you sent."
                            : "Career services usually checks new accounts within two working days. We will email you when it is done."}
                    </p>
                </div>

                {rejected && user.rejectionReason && (
                    <div className="mt-5 rounded-md border border-unmet/30 bg-unmet/5 p-3 text-sm">
                        <p className="font-semibold">Their note</p>
                        <p className="mt-1">{user.rejectionReason}</p>
                    </div>
                )}

                <dl className="mt-6 divide-y rounded-md border px-4 text-sm">
                    <Detail label="Name" value={`${user.firstName} ${user.lastName}`} />
                    <Detail label="Email" value={user.email} />
                    <Detail label="Student ID number" value={alumni?.idNumber} />
                    <Detail label="School" value={alumni?.school} />
                    <Detail label="Degree program" value={alumni?.program} />
                    <Detail label="Graduated" value={alumni?.gradYear} />
                    <Detail label="Age" value={personal && ageOn(personal.birthDate)} />
                    <Detail label="Mobile number" value={personal && formatMobile(personal.mobile)} />
                    <Detail label="Lives in" value={personal?.location} />
                    <Detail label="Employment" value={personal && (personal.jobTitle ? `${personal.jobTitle}, ${personal.employerName}` : personal.employmentStatus)} />
                    <Detail label="Aiming for" value={personal?.careerGoal} />
                    <Detail label="Career areas" value={areas.join(", ")} />
                    <Detail label="Organization" value={employer?.orgName} />
                    <Detail label="Your position" value={employer?.contactTitle} />
                </dl>

                <div className="mt-6 flex flex-col gap-2 sm:flex-row">
                    <Button asChild variant={rejected ? "default" : "outline"} className="flex-1">
                        <Link href="/onboarding">{rejected ? "Correct my details" : "Edit my details"}</Link>
                    </Button>
                    <Button asChild variant={rejected ? "outline" : "default"} className="flex-1">
                        <Link href="/feed">Look around Skillbridge</Link>
                    </Button>
                </div>
                <SignOutLink />
            </CardContent>
        </Card>
    );
}
