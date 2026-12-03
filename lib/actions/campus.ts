"use server";

// The tracer survey (alumni), and announcements and events (career services).
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { fieldErrors, formValues, type FormState } from "@/lib/forms";
import { homePathFor, isPastSignUp } from "@/lib/auth/home";
import { getCurrentUser, requestMeta } from "@/lib/auth/session";
import { recordAudit, type AuditAction, type AuditTarget } from "@/lib/audit";
import { isCommunityRole } from "@/lib/constants";
import { appUrl, sendMail } from "@/lib/mail";
import { findUserById, type IUser } from "@/models/user.model";
import { readAnswers } from "@/lib/tracer";
import { announcementSchema, eventSchema } from "@/lib/validation/campus";
import {
    canSeeEvent, deleteAnnouncement, deleteEvent, getEvent, listRsvpUserIds, saveAnnouncement, saveEvent, saveTracerResponse, setRsvp,
} from "@/models/campus.model";
import { notifyUser } from "@/lib/notify";
import { nowIso } from "@/lib/time";

const signedIn = async () => {
    const user = await getCurrentUser();
    if (!user) redirect("/login");
    if (!isPastSignUp(user)) redirect(homePathFor(user));
    return user;
}

const admin = async () => {
    const user = await signedIn();
    if (user.role !== "admin" || user.status !== "active") notFound();
    return user;
}

const refresh = () => revalidatePath("/", "layout");

const log = (actor: IUser, action: AuditAction, target: AuditTarget, details?: string) =>
    recordAudit({ action, actor, target, details, ip: requestMeta().ip });

const allValues = (formData: FormData) => {
    const values: Record<string, string> = formValues(formData);
    for (const key of Array.from(new Set(Array.from(formData.keys())))) {
        const all = formData.getAll(key).map(String);
        if (all.length > 1) values[key] = JSON.stringify(all);
    }
    return values;
}

export const saveTracerAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const user = await signedIn();
    if (user.role !== "alumni") return { message: "The tracer survey is for graduates." };
    if (user.status !== "active") return { message: "The tracer survey opens once career services verifies your account." };
    const { answers, errors } = readAnswers(formData);
    if (Object.keys(errors).length) return { errors, values: allValues(formData), message: "Please answer the highlighted questions." };
    const status = await saveTracerResponse(user.id, answers);
    refresh();
    return { ok: true, message: `Thank you! Your answers are saved. Employment status: ${status}.` };
}

export const saveAnnouncementAction = async (id: number | null, _state: FormState, formData: FormData): Promise<FormState> => {
    const user = await admin();
    const parsed = announcementSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(formData), message: "Check the highlighted fields." };
    const savedId = await saveAnnouncement(user.id, parsed.data, id ?? undefined);
    await log(user, "announcement_saved", { type: "announcement", id: savedId, label: parsed.data.title }, id ? "Edited" : "Posted");
    refresh();
    redirect("/admin/announcements?saved=1");
}

export const deleteAnnouncementAction = async (id: number, _state: FormState): Promise<FormState> => {
    const user = await admin();
    if (!(await deleteAnnouncement(id))) return { message: "This announcement was already removed." };
    await log(user, "announcement_removed", { type: "announcement", id, label: `Announcement #${id}` });
    refresh();
    return { ok: true, message: "Announcement removed." };
}

export const saveEventAction = async (id: number | null, _state: FormState, formData: FormData): Promise<FormState> => {
    const user = await admin();
    const parsed = eventSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(formData), message: "Check the highlighted fields." };
    const before = id ? await getEvent(id) : undefined;
    const savedId = await saveEvent(user.id, parsed.data, id ?? undefined);
    if (before && (["startsAt", "endsAt", "location", "linkUrl"] as const).some((key) => before[key] !== parsed.data[key])) {
        for (const userId of await listRsvpUserIds(before.id)) {
            const attendee = await findUserById(userId);
            if (attendee && !isCommunityRole(attendee.role)) {
                await sendMail({
                    to: attendee.email,
                    subject: `Event updated: ${parsed.data.title}`,
                    text: `Hi ${attendee.firstName},\n\nThe details for "${parsed.data.title}" changed.\n\nSee the updated event: ${appUrl()}/events#event-${before.id}`,
                });
            } else {
                await notifyUser(userId, { type: "event_changed", actorId: user.id, entityType: "event", entityId: before.id, data: { title: parsed.data.title } });
            }
        }
    }
    await log(user, "event_saved", { type: "event", id: savedId, label: parsed.data.title }, id ? "Edited" : "Posted");
    refresh();
    redirect("/admin/events?saved=1");
}

export const deleteEventAction = async (id: number, _state: FormState): Promise<FormState> => {
    const user = await admin();
    const event = await getEvent(id);
    if (event && (event.endsAt ?? event.startsAt) > nowIso()) {
        for (const userId of await listRsvpUserIds(id)) {
            const attendee = await findUserById(userId);
            if (attendee && !isCommunityRole(attendee.role)) {
                await sendMail({
                    to: attendee.email,
                    subject: `Event cancelled: ${event.title}`,
                    text: `Hi ${attendee.firstName},\n\n"${event.title}" was cancelled by career services.\n\nSee upcoming events: ${appUrl()}/events`,
                });
            } else {
                await notifyUser(userId, { type: "event_cancelled", actorId: user.id, entityType: "event", entityId: id, data: { title: event.title } });
            }
        }
    }
    if (!(await deleteEvent(id))) return { message: "This event was already removed." };
    await log(user, "event_removed", { type: "event", id, label: event?.title ?? `Event #${id}` });
    refresh();
    return { ok: true, message: "Event removed." };
}

export const setRsvpAction = async (eventId: number, choice: "going" | "interested" | "none", _state: FormState): Promise<FormState> => {
    const user = await signedIn();
    if (user.role === "reviewer") return { message: "Events are not part of a reviewer account." };
    if (user.status !== "active") return { message: "You can say you are coming once career services verifies your account." };
    const event = await getEvent(eventId);
    if (!event || !canSeeEvent(event, user.role)) return { message: "This event is no longer listed." };
    if ((event.endsAt ?? event.startsAt) < nowIso()) return { message: "This event has already ended." };
    const status = choice === "going" || choice === "interested" ? choice : null;
    if ((await setRsvp(eventId, user.id, status)) === "full") return { message: "Every place is taken. You can still mark yourself as interested." };
    revalidatePath("/events");
    revalidatePath("/feed");
    return { ok: true, message: status === "going" ? "See you there!" : status === "interested" ? "Marked as interested." : "Removed from your events." };
}
