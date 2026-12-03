"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fieldErrors, formValues, type FormState } from "@/lib/forms";
import { getCurrentUser } from "@/lib/auth/session";
import { appUrl, sendMail } from "@/lib/mail";
import { notifyUser } from "@/lib/notify";
import { fullDateTime } from "@/lib/relative-time";
import { nowIso } from "@/lib/time";
import { mentorSettingsFromForm, mentorSettingsSchema, mentorshipRequestSchema, mentorshipResponseSchema, sessionSchema } from "@/lib/validation/mentorship";
import {
    cancelMentorshipRequest, countActiveMentees, countPendingRequests, createMentorship, endMentorship, findOpenMentorship, getMentorSettings,
    getMentorship, getSession, proposeSession, respondToMentorship, saveMentorSettings, setSessionStatus, type SessionStatus,
} from "@/models/mentorship.model";
import { getAlumniDetails } from "@/models/profile.model";
import { findUserById } from "@/models/user.model";
import { isCommunityRole } from "@/lib/constants";
import { homePathFor, isPastSignUp } from "@/lib/auth/home";

const MAX_PENDING_REQUESTS = 3;

const signedIn = async () => {
    const user = await getCurrentUser();
    if (!user) redirect("/login");
    if (!isPastSignUp(user) || !isCommunityRole(user.role)) redirect(homePathFor(user));
    return user;
}

const refresh = () => revalidatePath("/", "layout");

const email = async (userId: number, subject: string, lines: string[]) => {
    const person = await findUserById(userId);
    if (person) await sendMail({ to: person.email, subject, text: [`Hi ${person.firstName},`, "", ...lines].join("\n") });
}

export const saveMentorSettingsAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const user = await signedIn();
    if (user.role !== "alumni") return { message: "Mentoring is between alumni." };
    const parsed = mentorSettingsSchema.safeParse(mentorSettingsFromForm(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(formData), message: "Check the highlighted fields." };
    await saveMentorSettings(user.id, parsed.data);
    refresh();
    return {
        ok: true,
        message: parsed.data.accepting ? "Saved. Graduates looking for a mentor can now find you." : "Saved. You are hidden from the mentor finder.",
    };
}

export const requestMentorAction = async (mentorId: number, _state: FormState, formData: FormData): Promise<FormState> => {
    const user = await signedIn();
    if (user.role !== "alumni") return { message: "Mentoring is between alumni." };
    if (user.status !== "active") return { message: "You can ask for a mentor once career services verifies your account." };

    const mentor = await findUserById(mentorId);
    const settings = mentor ? await getMentorSettings(mentor.id) : undefined;
    if (!mentor || mentor.id === user.id || mentor.role !== "alumni" || mentor.status !== "active" || !settings?.accepting) {
        return { message: "This person is not taking mentees right now." };
    }
    if ((await countActiveMentees(mentor.id)) >= settings.maxMentees) return { message: `${mentor.firstName} has no free mentoring places right now.` };
    const [mine, theirs] = await Promise.all([getAlumniDetails(user.id), getAlumniDetails(mentor.id)]);
    if (mine && theirs && theirs.gradYear > mine.gradYear) return { message: "Mentors are graduates of your batch or earlier." };
    if (await findOpenMentorship(user.id, mentor.id)) return { message: `You already have a request or mentorship with ${mentor.firstName}.` };
    if ((await countPendingRequests(user.id)) >= MAX_PENDING_REQUESTS) {
        return { message: `You can have ${MAX_PENDING_REQUESTS} requests waiting at a time. Cancel one or wait for a reply.` };
    }

    const parsed = mentorshipRequestSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(formData) };

    const id = await createMentorship(user.id, mentor.id, parsed.data.topic, parsed.data.message);
    await notifyUser(mentor.id, { type: "mentorship_request", actorId: user.id, entityType: "mentorship", entityId: id });
    await email(mentor.id, `${user.firstName} ${user.lastName} asked you to be their mentor`, [
        `${user.firstName} ${user.lastName} would like your guidance on: ${parsed.data.topic}.`, "",
        `"${parsed.data.message}"`, "", `Reply on Skillbridge: ${appUrl()}/mentorship/${id}`,
    ]);
    refresh();
    redirect(`/mentorship/${id}`);
}

export const respondMentorshipAction = async (id: number, accept: boolean, _state: FormState, formData: FormData): Promise<FormState> => {
    const user = await signedIn();
    const parsed = mentorshipResponseSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(formData) };
    if (accept && user.status !== "active") return { message: "You can mentor once career services verifies your account." };

    const result = await respondToMentorship(id, user.id, accept, parsed.data.message);
    if (result === "not_found") return { message: "This request is no longer waiting for your answer." };
    if (result === "full") return { message: "All your mentoring places are taken. Raise your limit in mentor settings, or end a mentorship first." };

    const mentorship = (await getMentorship(id))!;
    await notifyUser(mentorship.menteeId, { type: accept ? "mentorship_accepted" : "mentorship_declined", actorId: user.id, entityType: "mentorship", entityId: id });
    await email(mentorship.menteeId, accept ? `${user.firstName} accepted your mentorship request` : "About your mentorship request", [
        accept ? `${user.firstName} ${user.lastName} accepted your request. You can now message each other and plan your first session.`
            : `${user.firstName} ${user.lastName} cannot take your request right now. Try another mentor on Skillbridge.`,
        ...(parsed.data.message ? ["", `Their message: "${parsed.data.message}"`] : []),
        "", `${appUrl()}/mentorship/${id}`,
    ]);
    refresh();
    return { ok: true, message: accept ? `You are now ${mentorship.mentee.firstName}'s mentor.` : "Request declined. They have been told kindly." };
}

export const cancelMentorshipRequestAction = async (id: number, _state: FormState): Promise<FormState> => {
    const user = await signedIn();
    if (!(await cancelMentorshipRequest(id, user.id))) return { message: "This request can no longer be cancelled." };
    refresh();
    return { ok: true, message: "Request cancelled." };
}

export const endMentorshipAction = async (id: number, _state: FormState): Promise<FormState> => {
    const user = await signedIn();
    const mentorship = await getMentorship(id);
    if (!mentorship || !(await endMentorship(id, user.id))) return { message: "This mentorship is not active." };
    const otherId = mentorship.menteeId === user.id ? mentorship.mentorId : mentorship.menteeId;
    await notifyUser(otherId, { type: "mentorship_ended", actorId: user.id, entityType: "mentorship", entityId: id });
    refresh();
    return { ok: true, message: "Mentorship ended. Thank you for taking part. You can still message each other." };
}

export const proposeSessionAction = async (mentorshipId: number, _state: FormState, formData: FormData): Promise<FormState> => {
    const user = await signedIn();
    const mentorship = await getMentorship(mentorshipId);
    if (!mentorship || mentorship.status !== "accepted" || (mentorship.menteeId !== user.id && mentorship.mentorId !== user.id)) {
        return { message: "Sessions can be planned only in an active mentorship you are part of." };
    }
    const parsed = sessionSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(formData), message: "Check the highlighted fields." };

    await proposeSession(mentorshipId, user.id, parsed.data);
    const otherId = mentorship.menteeId === user.id ? mentorship.mentorId : mentorship.menteeId;
    await notifyUser(otherId, { type: "session_proposed", actorId: user.id, entityType: "mentorship", entityId: mentorshipId });
    await email(otherId, `${user.firstName} proposed a mentoring session`, [
        `${user.firstName} ${user.lastName} proposed a session on ${fullDateTime(parsed.data.scheduledAt)} (Philippine time).`, "",
        `Confirm it on Skillbridge: ${appUrl()}/mentorship/${mentorshipId}`,
    ]);
    refresh();
    return { ok: true, message: "Session proposed. We'll tell you when it is confirmed." };
}

export const setSessionStatusAction = async (sessionId: number, status: Exclude<SessionStatus, "proposed">, _state: FormState): Promise<FormState> => {
    const user = await signedIn();
    if (!["confirmed", "cancelled", "done"].includes(status)) return { message: "Unknown session status." };
    const session = await getSession(sessionId);
    const mentorship = session ? await getMentorship(session.mentorshipId) : undefined;
    if (!session || !mentorship || (mentorship.menteeId !== user.id && mentorship.mentorId !== user.id)) return { message: "You are not part of this session." };
    if (mentorship.status !== "accepted") return { message: "This mentorship has ended." };

    const allowed =
        status === "confirmed" ? session.status === "proposed" && session.proposedBy !== user.id
            : status === "cancelled" ? session.status === "proposed" || session.status === "confirmed"
                : session.status === "confirmed" && session.scheduledAt <= nowIso();
    if (!allowed) return { message: status === "done" ? "A session can be marked done once it has started." : "This session can no longer be changed that way." };

    await setSessionStatus(sessionId, status);
    const otherId = mentorship.menteeId === user.id ? mentorship.mentorId : mentorship.menteeId;
    if (status === "confirmed") await notifyUser(otherId, { type: "session_confirmed", actorId: user.id, entityType: "mentorship", entityId: mentorship.id });
    if (status === "cancelled") await notifyUser(otherId, { type: "session_cancelled", actorId: user.id, entityType: "mentorship", entityId: mentorship.id });
    refresh();
    return { ok: true, message: { confirmed: "Session confirmed.", cancelled: "Session cancelled.", done: "Marked as done." }[status] };
}
