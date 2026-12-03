"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/lib/forms";
import { getCurrentUser } from "@/lib/auth/session";
import { notifyUser } from "@/lib/notify";
import { removeConnection, respondToRequest, sendRequest, withdrawRequest } from "@/models/connection.model";
import { findUserById } from "@/models/user.model";
import { isCommunityRole } from "@/lib/constants";
import { homePathFor, isPastSignUp } from "@/lib/auth/home";

const signedIn = async () => {
    const user = await getCurrentUser();
    if (!user) redirect("/login");
    if (!isPastSignUp(user) || !isCommunityRole(user.role)) redirect(homePathFor(user));
    return user;
}

const refresh = () => revalidatePath("/", "layout");

export const connectAction = async (targetId: number, _state: FormState): Promise<FormState> => {
    const user = await signedIn();
    if (user.status !== "active") return { message: "You can connect once career services verifies your account." };
    if (user.role !== "alumni") return { message: "Connections are between alumni." };
    const target = await findUserById(targetId);
    if (!target || target.id === user.id || target.role !== "alumni" || target.status !== "active") return { message: "You cannot connect with this person." };

    const result = await sendRequest(user.id, target.id);
    if (result === "sent") await notifyUser(target.id, { type: "connection_request", actorId: user.id, entityType: "user", entityId: user.id });
    if (result === "accepted") await notifyUser(target.id, { type: "connection_accepted", actorId: user.id, entityType: "user", entityId: user.id });
    refresh();
    return { ok: true, message: result === "accepted" ? `You are now connected with ${target.firstName}.` : result === "sent" ? "Invitation sent." : undefined };
}

export const respondAction = async (connectionId: number, accept: boolean, _state: FormState): Promise<FormState> => {
    const user = await signedIn();
    if (accept && user.status !== "active") return { message: "You can connect once career services verifies your account." };
    const requesterId = await respondToRequest(user.id, connectionId, accept);
    if (!requesterId) return { message: "This invitation is no longer available." };
    if (accept) await notifyUser(requesterId, { type: "connection_accepted", actorId: user.id, entityType: "user", entityId: user.id });
    refresh();
    return { ok: true, message: accept ? "Connected." : "Invitation ignored." };
}

export const withdrawAction = async (connectionId: number, _state: FormState): Promise<FormState> => {
    const user = await signedIn();
    if (!(await withdrawRequest(user.id, connectionId))) return { message: "This invitation is no longer pending." };
    refresh();
    return { ok: true, message: "Invitation withdrawn." };
}

export const removeConnectionAction = async (otherId: number, _state: FormState): Promise<FormState> => {
    const user = await signedIn();
    if (!(await removeConnection(user.id, otherId))) return { message: "You are not connected with this person." };
    refresh();
    return { ok: true, message: "Connection removed." };
}
