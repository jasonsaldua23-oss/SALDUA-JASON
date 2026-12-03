import type { Metadata } from "next";
import { redirect } from "next/navigation";
import GraduateDetailsForm, { type GraduateFormSaved } from "@/components/auth/GraduateDetailsForm";
import OnboardingForm from "@/components/auth/OnboardingForm";
import SetupNotes from "@/components/auth/SetupNotes";
import { homePathFor, requireUser } from "@/lib/auth/guards";
import { formatMobile } from "@/lib/personal";
import type { IUser } from "@/models/user.model";
import { getAlumniDetails, getCareerPreferences, getEmployerDetails, getGraduateDetails } from "@/models/profile.model";
import { inviteAcceptedBy } from "@/models/invite.model";

export const metadata: Metadata = { title: "Your details" };

// what a graduate sent before (when correcting), or just the name from the sign-up form
const graduateSaved = async (user: IUser): Promise<GraduateFormSaved> => {
    const [alumni, details, preferences] = await Promise.all([
        getAlumniDetails(user.id),
        getGraduateDetails(user.id),
        getCareerPreferences(user.id),
    ]);
    return {
        text: {
            firstName: user.firstName, lastName: user.lastName,
            birthDate: details?.birthDate ?? "", mobile: details ? formatMobile(details.mobile) : "", location: details?.location ?? "",
            school: alumni?.school ?? "", program: alumni?.program ?? "", gradYear: alumni ? String(alumni.gradYear) : "", idNumber: alumni?.idNumber ?? "",
            employmentStatus: details?.employmentStatus ?? "", jobTitle: details?.jobTitle ?? "", employerName: details?.employerName ?? "",
            careerGoal: details?.careerGoal ?? "",
        },
        careerAreas: preferences.careerAreas,
        regions: preferences.regions,
    };
}

// a note from career services when they sent the details back
const SentBackNote = ({ reason }: { reason: string }) => (
    <div role="note" className="mb-5 rounded-xl border border-unmet/30 bg-unmet/5 px-4 py-3 text-sm">
        <p className="font-semibold">Career services asked you to correct this</p>
        <p className="mt-1">{reason}</p>
    </div>
);

export default async function OnboardingPage() {
    const user = await requireUser();
    if (!["onboarding", "pending", "rejected"].includes(user.status) || user.role === "admin") redirect(homePathFor(user));

    const firstTime = user.status === "onboarding";
    const rejected = user.status === "rejected";
    // employers career services invited: the organization's name is filled in, and no verification wait follows
    const invite = user.role === "employer" ? await inviteAcceptedBy(user.id) : undefined;
    const intro = user.role === "employer"
        ? firstTime
            ? invite
                ? `Career services invited ${invite.orgName}. Add your organization's details and your account is ready straight away.`
                : "One last step: tell us about the organization you hire for."
            : "Change what needs correcting, then send your details again."
        : firstTime
            ? "One last step: three short parts, about three minutes in all. Every answer is needed before you can use Skillbridge."
            : rejected
                ? "Correct what career services asked for, then send your details again. Everything you sent before is filled in."
                : "Change anything that is out of date, then send your details again.";

    const heading = (
        <div>
            <h1 className="page-title lg:text-[2rem]">
                {firstTime ? `Welcome, ${user.firstName}` : "Update your details"}
            </h1>
            <p className="mt-3 max-w-prose text-[0.9375rem] leading-relaxed text-muted-foreground">{intro}</p>
        </div>
    );
    const sentBack = rejected && user.rejectionReason ? <SentBackNote reason={user.rejectionReason} /> : null;

    if (user.role === "alumni") {
        return <GraduateDetailsForm heading={heading} notice={sentBack} saved={await graduateSaved(user)} resubmit={!firstTime} />;
    }

    const savedEmployer = (await getEmployerDetails(user.id)) ?? (invite ? { orgName: invite.orgName } : undefined);

    return (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[17.5rem_minmax(0,1fr)] lg:gap-x-16">
            <div className="lg:sticky lg:top-8 lg:self-start">
                {heading}
                <SetupNotes role="employer" className="mt-8 hidden lg:block" />
            </div>
            <div className="min-w-0">
                {sentBack}
                <OnboardingForm role="employer" invited={!!invite} saved={savedEmployer} />
                <SetupNotes role="employer" className="mt-6 lg:hidden" />
            </div>
        </div>
    );
}
