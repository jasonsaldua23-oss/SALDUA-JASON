"use server";

import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { personLabel, recordAudit } from "@/lib/audit";
import { homePathFor } from "@/lib/auth/home";
import { getCurrentUser, requestMeta } from "@/lib/auth/session";
import { isCommunityRole } from "@/lib/constants";
import { removeEvidence, saveEvidenceUpload } from "@/lib/evidence";
import { formValues, type FormState } from "@/lib/forms";
import { appUrl, sendMail } from "@/lib/mail";
import { notifyUser } from "@/lib/notify";
import { scalar } from "@/lib/db";
import { getEvidence, reviewEvidence } from "@/models/evidence.model";
import { findUserById } from "@/models/user.model";

const member = async () => {
    const user = await getCurrentUser();
    if (!user) redirect("/login");
    if (!isCommunityRole(user.role) || user.status === "unverified_email" || user.status === "onboarding") redirect(homePathFor(user));
    return user;
}

const careerServices = async () => {
    const user = await getCurrentUser();
    if (!user || user.role !== "admin" || user.status !== "active") notFound();
    return user;
}

const credentialName = async (certificationId: number) =>
    (await scalar<string>("SELECT cr.name FROM certifications c JOIN credentials cr ON cr.id = c.credential_id WHERE c.id = $1", [certificationId]))
        ?? "a certificate";

export const uploadEvidenceAction = async (certificationId: number, _state: FormState, formData: FormData): Promise<FormState> => {
    const user = await member();
    const result = await saveEvidenceUpload(formData.get("proof"), user.id, certificationId);
    if (!result.ok) return { errors: { proof: [result.error] } };
    revalidatePath("/", "layout");
    return { ok: true, message: "Proof sent. Career services will check it and let you know." };
}

export const removeEvidenceAction = async (certificationId: number, _state: FormState): Promise<FormState> => {
    const user = await member();
    if (!(await removeEvidence(user.id, certificationId))) return { message: "There is no proof to remove." };
    revalidatePath("/", "layout");
    return { ok: true, message: "Proof removed." };
}

const noteSchema = z.string().trim().max(300, "Use at most 300 characters.");

export const reviewEvidenceAction = async (certificationId: number, decision: "approved" | "returned", _state: FormState, formData: FormData): Promise<FormState> => {
    const admin = await careerServices();
    const values = formValues(formData);
    const note = noteSchema.safeParse(formData.get("note") ?? "");
    if (!note.success) return { errors: { note: [note.error.issues[0].message] }, values };
    if (decision === "returned" && !note.data) return { errors: { note: ["Say what is wrong, so the graduate can fix it."] }, values };
    const evidence = await getEvidence(certificationId);
    if (!evidence || !(await reviewEvidence(certificationId, admin.id, decision === "approved" ? "approved" : "returned", note.data))) {
        return { message: "This proof was already decided, or it was replaced." };
    }

    const owner = await findUserById(evidence.userId);
    const name = await credentialName(certificationId);
    await notifyUser(evidence.userId, {
        type: "evidence_reviewed", actorId: admin.id, entityType: "certification", entityId: certificationId,
        data: { name, decision, note: note.data },
    });
    if (owner) {
        await sendMail({
            to: owner.email,
            subject: decision === "approved" ? `Your proof of ${name} was checked` : `Please check your proof of ${name}`,
            text: [
                `Hi ${owner.firstName},`,
                "",
                decision === "approved"
                    ? `Career services checked your proof of ${name}. Your profile and applications now show it as checked.`
                    : `Career services could not accept your proof of ${name}. Their note:\n"${note.data}"\n\nYou can upload a clearer photo or PDF from your profile.`,
                "",
                `${appUrl()}/u/${owner.slug}#certifications`,
            ].join("\n"),
        });
    }
    await recordAudit({
        action: decision === "approved" ? "evidence_approved" : "evidence_returned", actor: admin,
        target: { type: "user", id: evidence.userId, label: owner ? personLabel(owner) : `Account #${evidence.userId}` },
        details: note.data ? `${name}. Note: ${note.data}` : name, ip: requestMeta().ip,
    });
    revalidatePath("/admin", "layout");
    return { ok: true, message: decision === "approved" ? "Approved." : "Returned with your note." };
}
