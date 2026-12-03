"use server";

import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { recordAudit } from "@/lib/audit";
import { inviteEmployer, joinFromInvite, resendInvite } from "@/lib/auth/invites";
import { passwordSchema } from "@/lib/validation/auth";
import { getCurrentUser, requestMeta, startSession } from "@/lib/auth/session";
import { fieldErrors, formValues, type FormState } from "@/lib/forms";
import { getInvite, revokeInvite } from "@/models/invite.model";

const careerServices = async () => {
    const user = await getCurrentUser();
    if (!user || user.role !== "admin" || user.status !== "active") notFound();
    return user;
}

const inviteSchema = z.object({
    orgName: z.string().trim().min(2, "Enter the organization's name.").max(150, "Use at most 150 characters."),
    email: z.string().trim().toLowerCase().max(254, "Use a shorter email address.").pipe(z.email("Enter a valid email address.")),
    message: z.string().trim().max(500, "Use at most 500 characters.").default(""),
});

export const inviteEmployerAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const admin = await careerServices();
    const parsed = inviteSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(formData) };
    const result = await inviteEmployer(admin, parsed.data);
    if (!result.ok) {
        return {
            errors: { email: [result.error === "has_account" ? "This email already has a Skillbridge account." : "This email already has an open invitation. Send it again from the list."] },
            values: formValues(formData),
        };
    }
    await recordAudit({ action: "employer_invited", actor: admin, target: { type: "invite", id: result.id, label: `${parsed.data.orgName} (${parsed.data.email})` }, ip: requestMeta().ip });
    revalidatePath("/admin/invites");
    return { ok: true, message: `Invitation sent to ${parsed.data.email}.` };
}

export const resendInviteAction = async (id: number, _state: FormState): Promise<FormState> => {
    const admin = await careerServices();
    const invite = await resendInvite(id, admin);
    if (!invite) return { message: "This invitation can no longer be sent (it was used or withdrawn, or the email now has an account)." };
    await recordAudit({ action: "employer_invite_resent", actor: admin, target: { type: "invite", id, label: `${invite.orgName} (${invite.email})` }, ip: requestMeta().ip });
    revalidatePath("/admin/invites");
    return { ok: true, message: `A new link was sent to ${invite.email}. The old one no longer works.` };
}

export const revokeInviteAction = async (id: number, _state: FormState): Promise<FormState> => {
    const admin = await careerServices();
    const invite = await getInvite(id);
    if (!invite || !(await revokeInvite(id))) return { message: "This invitation was already used or withdrawn." };
    await recordAudit({ action: "employer_invite_revoked", actor: admin, target: { type: "invite", id, label: `${invite.orgName} (${invite.email})` }, ip: requestMeta().ip });
    revalidatePath("/admin/invites");
    return { ok: true, message: "Invitation withdrawn. Its link no longer works." };
}

const joinSchema = z.object({
    firstName: z.string().trim().min(1, "Enter your first name.").max(60, "Use at most 60 characters."),
    lastName: z.string().trim().min(1, "Enter your last name.").max(60, "Use at most 60 characters."),
    password: passwordSchema,
    consent: z.literal("on", { error: "You need to agree to continue." }),
});

export const joinFromInviteAction = async (token: string, _state: FormState, formData: FormData): Promise<FormState> => {
    if (await getCurrentUser()) return { message: "Sign out first, then open the invitation link again." };
    const values = formValues(formData, ["password"]);
    const parsed = joinSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
    const result = await joinFromInvite(token, parsed.data);
    if (!result.ok) {
        return { message: result.error === "has_account" ? "This email already has a Skillbridge account. Sign in instead." : "This invitation link no longer works. Ask career services for a new one." };
    }
    await recordAudit({ action: "account_created", actor: result.user, details: `Employer, invited (${result.invite.orgName})`, ip: requestMeta().ip });
    await startSession(result.user.id);
    redirect("/onboarding");
}
