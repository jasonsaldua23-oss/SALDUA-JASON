// Employer invitations from career services.
import { recordAudit, personLabel } from "@/lib/audit";
import { appUrl, sendMail } from "@/lib/mail";
import { notifyUser } from "@/lib/notify";
import {
    INVITE_DAYS, acceptInvite, createInvite, findUsableInvite, getInvite, hasOpenInvite, inviteAcceptedBy, renewInvite, type IInvite,
} from "@/models/invite.model";
import { findUserById, findUserRowByEmail, insertUser, setVerificationDecision, type IUser } from "@/models/user.model";
import { isUniqueViolation, scalar, tx } from "@/lib/db";
import { hashPassword } from "./password";

const inviteEmail = async (to: string, orgName: string, message: string, token: string, inviter: string) => sendMail({
    to,
    subject: `${orgName} is invited to Skillbridge`,
    sensitive: true,
    text: [
        "Hello,",
        "",
        `${inviter} of career services invites ${orgName} to Skillbridge, where graduates of every degree program find jobs that match their skills.`,
        "You can post openings, see applicants ranked by how well they meet your requirements, and invite strong candidates to apply.",
        ...(message ? ["", `Their note: "${message}"`] : []),
        "",
        "Create your employer account here:",
        `${appUrl()}/join/${token}`,
        "",
        `The link works for ${INVITE_DAYS} days and only for this email address. Your account is verified as soon as you add your organization's details.`,
    ].join("\n"),
});

export type InviteResult = { ok: true, id: number } | { ok: false, error: "has_account" | "already_invited" };

export const inviteEmployer = async (admin: IUser, input: { email: string, orgName: string, message: string }): Promise<InviteResult> => {
    if (await findUserRowByEmail(input.email)) return { ok: false, error: "has_account" };
    if (await hasOpenInvite(input.email)) return { ok: false, error: "already_invited" };
    const { id, token } = await createInvite({ ...input, invitedBy: admin.id });
    await inviteEmail(input.email, input.orgName, input.message, token, `${admin.firstName} ${admin.lastName}`);
    return { ok: true, id };
}

export const resendInvite = async (id: number, admin: IUser) => {
    const invite = await getInvite(id);
    if (!invite || invite.state === "accepted" || invite.state === "withdrawn") return undefined;
    if (await findUserRowByEmail(invite.email)) return undefined;
    const token = await renewInvite(id);
    if (!token) return undefined;
    await inviteEmail(invite.email, invite.orgName, invite.message, token, `${admin.firstName} ${admin.lastName}`);
    return getInvite(id);
}

export type JoinResult = { ok: true, user: IUser, invite: IInvite } | { ok: false, error: "invalid" | "has_account" };

export const joinFromInvite = async (token: string, input: { firstName: string, lastName: string, password: string }): Promise<JoinResult> => {
    const invite = await findUsableInvite(token);
    if (!invite) return { ok: false, error: "invalid" };
    if (await findUserRowByEmail(invite.email)) return { ok: false, error: "has_account" };
    const passwordHash = await hashPassword(input.password);
    try {
        return await tx(async () => {
            if (await findUserRowByEmail(invite.email)) return { ok: false as const, error: "has_account" as const };
            const userId = await insertUser({
                role: "employer", firstName: input.firstName, lastName: input.lastName,
                email: invite.email, passwordHash, status: "onboarding", emailVerified: true, welcome: true,
            });
            if (!(await acceptInvite(invite.id, userId))) {
                throw Object.assign(new Error("invite_invalid"), { code: "INVITE_INVALID" });
            }
            return { ok: true as const, user: (await findUserById(userId))!, invite };
        });
    } catch (error) {
        if ((error as { code?: string })?.code === "INVITE_INVALID") return { ok: false, error: "invalid" };
        if (isUniqueViolation(error, "users_email_key")) return { ok: false, error: "has_account" };
        throw error;
    }
}

export const verifyIfInvited = async (user: IUser, ip: string | null) => {
    const invite = await inviteAcceptedBy(user.id);
    if (!invite || user.role !== "employer") return false;
    let inviter = invite.invitedBy ? await findUserById(invite.invitedBy) : undefined;
    if (!inviter) {
        const fallbackId = await scalar<number>("SELECT id FROM users WHERE role = 'admin' AND status = 'active' ORDER BY id LIMIT 1");
        inviter = fallbackId ? await findUserById(fallbackId) : undefined;
    }
    if (!inviter || !(await setVerificationDecision(user.id, inviter.id, "active"))) return false;
    await notifyUser(user.id, { type: "verified" });
    await recordAudit({
        action: "account_verified", actor: inviter, target: { type: "user", id: user.id, label: personLabel(user) },
        details: `Invited employer (${invite.orgName}): verified when their details arrived`, ip,
    });
    await sendMail({
        to: user.email,
        subject: "Your Skillbridge employer account is ready",
        text: [`Hi ${user.firstName},`, "", "Thanks for adding your organization's details. Your account is verified: you can post jobs now.", `${appUrl()}/jobs/new`].join("\n"),
    });
    return true;
}
