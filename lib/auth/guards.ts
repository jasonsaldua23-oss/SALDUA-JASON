// Page guards: who may see a page, and where everyone else goes
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { IUser } from "@/models/user.model";
import { isCommunityRole } from "@/lib/constants";
import { getCurrentUser } from "./session";
import { homePathFor } from "./home";

export { homePathFor, isPastSignUp } from "./home";

export const isVerified = (user: IUser) => user.status === "active";

export const currentPath = () => headers().get("x-pathname") || "/feed";

export const requireUser = async () => {
    const user = await getCurrentUser();
    if (!user) redirect(`/login?next=${encodeURIComponent(currentPath())}`);
    return user;
}

export const requireAppUser = async () => {
    const user = await requireUser();
    if (user.status === "unverified_email" || user.status === "onboarding") redirect(homePathFor(user));
    return user;
}

export const requireAdmin = async () => {
    const user = await requireAppUser();
    if (user.role !== "admin" || user.status !== "active") notFound();
    return user;
}

export const requireCommunityUser = async () => {
    const user = await requireAppUser();
    if (!isCommunityRole(user.role)) notFound();
    return user;
}

export const requireAlumni = async () => {
    const user = await requireAppUser();
    if (user.role !== "alumni") notFound();
    return user;
}

export const requireEmployer = async () => {
    const user = await requireAppUser();
    if (user.role !== "employer") notFound();
    return user;
}

export const requireFaculty = async () => {
    const user = await requireAppUser();
    if (user.role !== "faculty") notFound();
    return user;
}

export const requireReviewer = async () => {
    const user = await requireAppUser();
    if (user.role !== "reviewer") notFound();
    return user;
}
