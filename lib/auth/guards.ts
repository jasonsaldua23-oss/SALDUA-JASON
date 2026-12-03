// Page guards: who may see a page, and where everyone else goes
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { IUser } from "@/models/user.model";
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
    if (user.role !== "admin") notFound();
    return user;
}
