// Where each person belongs. Kept apart from the page guards so it can be used (and tested) without a request.
import type { IUser } from "@/models/user.model";

// each role starts on its own page: graduates on the feed, employers on hiring, career services on the dashboard,
// faculty on the graduate outcome reports, research reviewers on their evaluation cases
const ROLE_HOME = { alumni: "/feed", employer: "/hiring", admin: "/admin", faculty: "/outcomes", reviewer: "/review" } as const;

// where a person belongs right after signing in
export const homePathFor = (user: Pick<IUser, "role" | "status">) => {
    if (user.status === "unverified_email") return "/verify-email";
    if (user.status === "onboarding") return "/onboarding";
    return ROLE_HOME[user.role];
}

// signed up far enough to use the app (not still confirming the email or sending details)
export const isPastSignUp = (user: Pick<IUser, "status">) => user.status !== "unverified_email" && user.status !== "onboarding";
