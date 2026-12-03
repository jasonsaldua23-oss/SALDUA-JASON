import type { Metadata } from "next";
import { UserCheck } from "lucide-react";
import VerificationActions from "@/components/admin/VerificationActions";
import EmptyState from "@/components/EmptyState";
import UserAvatar from "@/components/UserAvatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth/guards";
import { ageOn, formatMobile } from "@/lib/personal";
import { getAlumniDetails, getEmployerDetails, getGraduateDetails } from "@/models/profile.model";
import { listUsersByStatus } from "@/models/user.model";

export const metadata: Metadata = { title: "Verifications" };

const ROLE_BADGE = { alumni: "Alumni", employer: "Employer", admin: "Admin", faculty: "Faculty", reviewer: "Reviewer" } as const;
const formatDate = (iso: string | null) =>
    iso ? new Date(iso).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" }) : "";

export default async function VerificationsPage() {
    await requireAdmin();
    const pendingUsers = await listUsersByStatus("pending");
    const pending = await Promise.all(pendingUsers.map(async (user) => ({
        user,
        alumni: user.role === "alumni" ? await getAlumniDetails(user.id) : undefined,
        employer: user.role === "employer" ? await getEmployerDetails(user.id) : undefined,
        personal: user.role === "alumni" ? await getGraduateDetails(user.id) : undefined,
    })));

    return (
        <div className="space-y-4">
            <div className="px-1 md:px-0">
                <h1 className="page-title">Verifications</h1>
                <p className="text-sm text-muted-foreground">Check each graduate against their school&apos;s records, or each employer against public information, before verifying.</p>
            </div>

            {pending.length === 0 ? (
                <Card>
                    <EmptyState icon={UserCheck} title="No one is waiting">
                        New alumni and employers appear here after they confirm their email and send their details.
                    </EmptyState>
                </Card>
            ) : (
                <ul className="space-y-3">
                    {pending.map(({ user, alumni, employer, personal }) => {
                        const name = `${user.firstName} ${user.lastName}`;
                        return (
                            <li key={user.id}>
                                <Card className="p-4">
                                    <article aria-label={name} className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_16rem]">
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-3">
                                                <UserAvatar firstName={user.firstName} lastName={user.lastName} className="h-10 w-10 text-sm" />
                                                <div className="min-w-0">
                                                    <h2 className="font-semibold">{name} <Badge variant="secondary" className="ml-1 align-middle">{ROLE_BADGE[user.role]}</Badge></h2>
                                                    <p className="truncate text-sm text-muted-foreground">{user.email} · sent {formatDate(user.submittedAt)}</p>
                                                </div>
                                            </div>
                                            <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                                                {alumni && <>
                                                    <div><dt className="inline text-muted-foreground">Student ID: </dt><dd className="inline font-medium">{alumni.idNumber}</dd></div>
                                                    <div><dt className="inline text-muted-foreground">School: </dt><dd className="inline font-medium">{alumni.school}</dd></div>
                                                    <div><dt className="inline text-muted-foreground">Program: </dt><dd className="inline font-medium">{alumni.program}</dd></div>
                                                    <div><dt className="inline text-muted-foreground">Graduated: </dt><dd className="inline font-medium">{alumni.gradYear}</dd></div>
                                                </>}
                                                {personal && <>
                                                    <div><dt className="inline text-muted-foreground">Age: </dt><dd className="inline font-medium">{ageOn(personal.birthDate)}</dd></div>
                                                    <div><dt className="inline text-muted-foreground">Mobile: </dt><dd className="inline font-medium">{formatMobile(personal.mobile)}</dd></div>
                                                    <div><dt className="inline text-muted-foreground">Lives in: </dt><dd className="inline font-medium">{personal.location}</dd></div>
                                                    <div><dt className="inline text-muted-foreground">Employment: </dt><dd className="inline font-medium">{personal.employmentStatus}</dd></div>
                                                </>}
                                                {employer && <>
                                                    <div><dt className="inline text-muted-foreground">Organization: </dt><dd className="inline font-medium">{employer.orgName}</dd></div>
                                                    <div><dt className="inline text-muted-foreground">Industry: </dt><dd className="inline font-medium">{employer.industry}</dd></div>
                                                    <div><dt className="inline text-muted-foreground">Location: </dt><dd className="inline font-medium">{employer.region}</dd></div>
                                                    <div><dt className="inline text-muted-foreground">Contact: </dt><dd className="inline font-medium">{employer.contactTitle}</dd></div>
                                                    {employer.website && <div className="sm:col-span-2"><dt className="inline text-muted-foreground">Website: </dt><dd className="inline break-all font-medium">{employer.website}</dd></div>}
                                                </>}
                                            </dl>
                                        </div>
                                        <VerificationActions userId={user.id} name={name} />
                                    </article>
                                </Card>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}
