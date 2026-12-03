import nextDynamic from "next/dynamic";
import { notFound, redirect } from "next/navigation";
import AppNav from "@/components/layout/AppNav";

export const dynamic = "force-dynamic";
import GuestNav from "@/components/layout/GuestNav";
import VerificationBanner from "@/components/layout/VerificationBanner";
import LiveUpdates from "@/components/realtime/LiveUpdates";

// Loaded only on the pages that show them, so members' pages don't download the dialog code they never see:
// the guest "join to continue" prompt (guests only) and the one-time welcome (a new account's first page).
const SignInPromptProvider = nextDynamic(() => import("@/components/guest/SignInPrompt").then((module) => module.SignInPromptProvider));
const WelcomeDialog = nextDynamic(() => import("@/components/layout/WelcomeDialog"));
import { currentPath, homePathFor, isPastSignUp } from "@/lib/auth/guards";
import { isPreviewPath, pathnameOf } from "@/lib/auth/preview";
import { getCurrentUser } from "@/lib/auth/session";
import { isCommunityRole, type Role, type StaffRole } from "@/lib/constants";
import { fileUrl } from "@/lib/files";
import { countPendingVerifications, countOpenReports } from "@/models/admin.model";
import { countPendingEvidence } from "@/models/evidence.model";
import { countIncomingRequests } from "@/models/connection.model";
import { countToReview, listInvitesFor } from "@/models/hiring.model";
import { countUnreadConversations } from "@/models/message.model";
import { countUnreadNotifications } from "@/models/notification.model";
import { getProfileBasics } from "@/models/profile.model";

// sections that belong to one role; everyone else gets "not found"
const ROLE_SECTIONS: [prefix: string, role: Role][] = [
    ["/admin", "admin"], ["/hiring", "employer"], ["/jobs/new", "employer"], ["/jobs/posted", "employer"],
    ["/career", "alumni"], ["/plans", "alumni"], ["/jobs/saved", "alumni"], ["/applications", "alumni"], ["/mentorship", "alumni"], ["/tracer", "alumni"],
    ["/outcomes", "faculty"], ["/review", "reviewer"],
];

// Staff accounts are not part of the community: they see only these pages, and everything else answers "not found".
// Faculty read aggregate reports; reviewers rate blinded evaluation cases and must not see who the graduates are.
const STAFF_PAGES: Record<StaffRole, string[]> = {
    faculty: ["/outcomes", "/events", "/settings"],
    reviewer: ["/review", "/settings"],
};

const within = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(`${prefix}?`);

const roleBadges = async (userId: number, role: Role): Promise<Record<string, number>> => {
    if (role === "alumni") {
        const [incoming, invites] = await Promise.all([countIncomingRequests(userId), listInvitesFor(userId)]);
        return { "/network": incoming, "/career": invites.filter((invite) => !invite.applied).length };
    }
    if (role === "employer") return { "/hiring": await countToReview(userId) };
    if (role === "admin") {
        const [verifications, reports, evidence] = await Promise.all([
            countPendingVerifications(), countOpenReports(), countPendingEvidence(),
        ]);
        return { "/admin": verifications + reports + evidence };
    }
    return {};
}

// the bottom padding keeps content clear of the phone tab bar
const Main = ({ children }: { children: React.ReactNode }) => (
    <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-6 lg:px-6 lg:pb-14 lg:pt-8">{children}</main>
);

export default async function AppLayout({ children }: { children: React.ReactNode }) {
    const user = await getCurrentUser();
    const path = currentPath();

    // Guests may look at the preview pages (lib/auth/preview.ts); anything they try to do there asks them to sign in.
    // Every other page needs an account.
    if (!user) {
        if (!isPreviewPath(pathnameOf(path))) redirect(`/login?next=${encodeURIComponent(path)}`);
        return (
            <SignInPromptProvider>
                <GuestNav />
                <Main>{children}</Main>
            </SignInPromptProvider>
        );
    }
    // signed up but not finished (email not confirmed, or the required details not sent): back to that step
    if (!isPastSignUp(user)) redirect(homePathFor(user));

    // The check is made here, above the loading skeleton (loading.tsx), because once the skeleton
    // has started streaming the status code is fixed at 200.
    const section = ROLE_SECTIONS.find(([prefix]) => within(path, prefix));
    if (section && section[1] !== user.role) notFound();
    if (!isCommunityRole(user.role) && !STAFF_PAGES[user.role].some((prefix) => within(path, prefix))) notFound();

    const [roleCounts, unreadMessages, unreadNotifications, basics] = await Promise.all([
        roleBadges(user.id, user.role),
        isCommunityRole(user.role) ? countUnreadConversations(user.id) : Promise.resolve(0),
        isCommunityRole(user.role) ? countUnreadNotifications(user.id) : Promise.resolve(0),
        getProfileBasics(user.id),
    ]);
    const badges = isCommunityRole(user.role)
        ? { ...roleCounts, "/messaging": unreadMessages, "/notifications": unreadNotifications }
        : roleCounts;

    return (
        <>
            <AppNav user={user} photoUrl={fileUrl(basics.photoFileId)} badges={badges} />
            <VerificationBanner user={user} />
            <LiveUpdates />
            <Main>{children}</Main>
            {user.welcomePending && (user.role === "alumni" || user.role === "employer") && (
                <WelcomeDialog firstName={user.firstName} role={user.role} slug={user.slug} verified={user.status === "active"} />
            )}
        </>
    );
}
