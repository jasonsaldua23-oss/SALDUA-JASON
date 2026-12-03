"use server";

import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fieldErrors, formValues, type FormState } from "@/lib/forms";
import { CAREER_AREAS, ROLE_LABELS, isCommunityRole } from "@/lib/constants";
import { rejectSchema, staffAccountSchema } from "@/lib/validation/auth";
import { approveUser, createStaffAccount, isWaitingForPassword, rejectUser, sendStaffPasswordLink } from "@/lib/auth/service";
import { getCurrentUser, requestMeta } from "@/lib/auth/session";
import { TWO_FACTOR_POLICY_LABELS, setTwoFactorPolicy } from "@/lib/auth/two-factor";
import {
    addSkill, closeReports, deleteMessage, reviewCredential, rolesAvailableTo, saveMatchWeights, setCommentHidden, setCredentialActive,
    setJobHidden, setPostHidden, setRole, setSkillActive, setSuspended,
} from "@/models/admin.model";
import { deleteResource, saveResource } from "@/models/plan.model";
import { weightsFrozenAt } from "@/models/evaluation.model";
import { findUserById, type IUser } from "@/models/user.model";
import { personLabel, recordAudit, type AuditAction, type AuditTarget } from "@/lib/audit";
import { normalizeCredential } from "@/lib/catalogue";
import { all, scalar, tx } from "@/lib/db";

const skillName = async (id: number) => (await scalar<string>("SELECT name FROM skills WHERE id = $1", [id])) ?? `Skill #${id}`;
const credentialName = async (id: number) => (await scalar<string>("SELECT name FROM credentials WHERE id = $1", [id])) ?? `Credential #${id}`;

const currentAdmin = async () => {
    const user = await getCurrentUser();
    if (!user || user.role !== "admin" || user.status !== "active") notFound();
    return user;
}

const log = (admin: IUser, action: AuditAction, target?: AuditTarget, details?: string) =>
    recordAudit({ action, actor: admin, target, details, ip: requestMeta().ip });

const userTarget = async (userId: number): Promise<AuditTarget> => {
    const person = await findUserById(userId);
    return { type: "user", id: userId, label: person ? personLabel(person) : `Account #${userId}` };
}

export const approveUserAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const admin = await currentAdmin();
    const userId = z.coerce.number().int().positive().safeParse(formData.get("userId"));
    if (!userId.success) return { message: "Unknown account." };

    const done = await approveUser(admin.id, userId.data);
    if (done) await log(admin, "account_verified", await userTarget(userId.data));
    revalidatePath("/admin", "layout");
    return done ? { ok: true, message: "Verified." } : { message: "This account was already decided by someone else." };
}

export const rejectUserAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const admin = await currentAdmin();
    const parsed = rejectSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values: { reason: String(formData.get("reason") ?? "") } };

    const done = await rejectUser(admin.id, parsed.data.userId, parsed.data.reason);
    if (done) await log(admin, "account_sent_back", await userTarget(parsed.data.userId), `Note: ${parsed.data.reason}`);
    revalidatePath("/admin", "layout");
    return done ? { ok: true, message: "Sent back with your note." } : { message: "This account was already decided by someone else." };
}

export const setSuspendedAction = async (userId: number, suspended: boolean, _state: FormState): Promise<FormState> => {
    const admin = await currentAdmin();
    if (userId === admin.id) return { message: "You cannot suspend your own account." };
    const target = await findUserById(userId);
    if (!target) return { message: "Unknown account." };
    const outcome = await tx(async () => {
        if (suspended && target.role === "admin") {
            const admins = await all<{ id: number }>("SELECT id FROM users WHERE role = 'admin' AND status = 'active' FOR UPDATE");
            if (admins.length <= 1) return "last_admin" as const;
        }
        return (await setSuspended(userId, !!suspended)) ? "ok" as const : "invalid" as const;
    });
    if (outcome === "last_admin") return { message: "Skillbridge needs at least one career services account." };
    if (outcome === "invalid") return { message: suspended ? "Only verified accounts can be suspended." : "This account is not suspended." };
    await log(admin, suspended ? "account_suspended" : "account_reinstated", await userTarget(userId));
    revalidatePath("/", "layout");
    return {
        ok: true,
        message: suspended ? `${target.firstName} is suspended and signed out. Their posts and jobs are hidden.` : `${target.firstName} can use Skillbridge again.`,
    };
}

export const setRoleAction = async (userId: number, _state: FormState, formData: FormData): Promise<FormState> => {
    const admin = await currentAdmin();
    const role = z.enum(["alumni", "employer", "admin"]).safeParse(formData.get("role"));
    if (!role.success) return { message: "Choose a role." };
    if (userId === admin.id) return { message: "Ask another career services member to change your own role." };
    const target = await findUserById(userId);
    if (!target) return { message: "Unknown account." };
    if (target.status !== "active") return { message: "Only verified active accounts can change roles." };
    if (!isCommunityRole(target.role)) return { message: "Staff accounts keep their role. Suspend this account and add a new one instead." };
    if (target.role === role.data) return { ok: true };
    if (!(await rolesAvailableTo(userId)).includes(role.data)) {
        return {
            message: role.data === "alumni" ? "This person has no graduate details (school, program, year), so they cannot be a graduate."
                : "This person has no organization details, so they cannot be an employer.",
        };
    }
    const ok = await tx(async () => {
        if (target.role === "admin" && target.status === "active") {
            const admins = await all<{ id: number }>("SELECT id FROM users WHERE role = 'admin' AND status = 'active' FOR UPDATE");
            if (admins.length <= 1) return false;
        }
        await setRole(userId, role.data);
        return true;
    });
    if (!ok) return { message: "Skillbridge needs at least one career services account." };
    await log(admin, "role_changed", await userTarget(userId), `${ROLE_LABELS[target.role]} to ${ROLE_LABELS[role.data]}`);
    revalidatePath("/", "layout");
    return { ok: true, message: `${target.firstName} is now ${ROLE_LABELS[role.data].toLowerCase()}.` };
}

export const createStaffAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const admin = await currentAdmin();
    const parsed = staffAccountSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(formData) };
    const result = await createStaffAccount(parsed.data);
    if (!result.ok) return { errors: { email: ["This email already has a Skillbridge account."] }, values: formValues(formData) };
    await log(admin, "staff_account_created", await userTarget(result.userId), ROLE_LABELS[parsed.data.role]);
    revalidatePath("/admin/users");
    return { ok: true, message: `${parsed.data.firstName} was added and emailed a link to choose a password.` };
}

export const resendStaffLinkAction = async (userId: number, _state: FormState): Promise<FormState> => {
    const admin = await currentAdmin();
    const target = await findUserById(userId);
    if (!target || !isWaitingForPassword(target)) return { message: "This person has already chosen a password." };
    const sent = await sendStaffPasswordLink(target);
    if (!sent.ok) return { message: `A link was just sent. You can send another in ${sent.retryInSeconds} seconds.` };
    await log(admin, "staff_link_resent", await userTarget(userId));
    return { ok: true, message: `A new link was emailed to ${target.firstName}.` };
}

export const setPostHiddenAction = async (postId: number, hidden: boolean, _state: FormState): Promise<FormState> => {
    const admin = await currentAdmin();
    if (!(await setPostHidden(postId, admin.id, !!hidden))) return { message: "This post no longer exists." };
    if (hidden) await closeReports("post", postId, admin.id, "removed");
    await log(admin, hidden ? "post_hidden" : "post_shown", { type: "post", id: postId, label: `Post #${postId}` });
    revalidatePath("/", "layout");
    return { ok: true, message: hidden ? "Post hidden from everyone." : "Post visible again." };
}

export const setJobHiddenAction = async (jobId: number, hidden: boolean, _state: FormState): Promise<FormState> => {
    const admin = await currentAdmin();
    if (!(await setJobHidden(jobId, admin.id, !!hidden))) return { message: "This job no longer exists." };
    if (hidden) await closeReports("job", jobId, admin.id, "removed");
    await log(admin, hidden ? "job_hidden" : "job_shown", { type: "job", id: jobId, label: `Job #${jobId}` });
    revalidatePath("/", "layout");
    return { ok: true, message: hidden ? "Job hidden. Its applicants can still see their application." : "Job visible again." };
}

const TARGETS = ["post", "comment", "job", "user", "message"] as const;

export const resolveReportAction = async (targetType: string, targetId: number, decision: "kept" | "removed", _state: FormState): Promise<FormState> => {
    const admin = await currentAdmin();
    const type = TARGETS.find((t) => t === targetType);
    if (!type || !Number.isInteger(targetId) || (decision !== "kept" && decision !== "removed")) return { message: "Unknown report." };
    if (decision === "removed") {
        if (type === "post") await setPostHidden(targetId, admin.id, true);
        if (type === "comment") await setCommentHidden(targetId, true);
        if (type === "job") await setJobHidden(targetId, admin.id, true);
        if (type === "message") await deleteMessage(targetId);
        if (type === "user") {
            if ((await findUserById(targetId))?.role === "admin") return { message: "Career services accounts cannot be suspended from a report." };
            await setSuspended(targetId, true);
        }
    }
    if (!(await closeReports(type, targetId, admin.id, decision))) return { message: "These reports were already handled." };
    await log(admin, decision === "kept" ? "report_kept" : "report_removed",
        type === "user" ? await userTarget(targetId) : { type, id: targetId, label: `${type[0].toUpperCase()}${type.slice(1)} #${targetId}` });
    revalidatePath("/", "layout");
    return { ok: true, message: decision === "kept" ? "Kept. The reports are closed." : type === "user" ? "Account suspended and reports closed." : "Removed and reports closed." };
}

const skillSchema = z.object({
    name: z.string().trim().min(2, "Enter the skill's name.").max(80, "Use at most 80 characters."),
    category: z.enum([...CAREER_AREAS, "Workplace skills"], { error: "Choose a category." }),
});

export const addSkillAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const admin = await currentAdmin();
    const parsed = skillSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(formData) };
    if (!(await addSkill(parsed.data.name, parsed.data.category))) return { errors: { name: ["That skill is already in the catalogue."] }, values: parsed.data };
    await log(admin, "skill_added", { type: "skill", label: parsed.data.name }, parsed.data.category);
    revalidatePath("/admin/catalogue");
    return { ok: true, message: `${parsed.data.name} added.` };
}

export const setSkillActiveAction = async (skillId: number, active: boolean, _state: FormState): Promise<FormState> => {
    const admin = await currentAdmin();
    if (!(await setSkillActive(skillId, !!active))) return { message: "Unknown skill." };
    await log(admin, active ? "skill_restored" : "skill_retired", { type: "skill", id: skillId, label: await skillName(skillId) });
    revalidatePath("/admin/catalogue");
    return { ok: true, message: active ? "Skill can be chosen again." : "Skill retired. People and jobs that list it keep it." };
}

export const reviewCredentialAction = async (credentialId: number, _state: FormState, formData: FormData): Promise<FormState> => {
    const admin = await currentAdmin();
    const name = z.string().trim().min(2, "Enter the credential's name.").max(150, "Use at most 150 characters.")
        .refine((v) => normalizeCredential(v).length >= 2, "Include letters or numbers in the credential's name.")
        .safeParse(formData.get("name"));
    if (!name.success) return { errors: { name: [name.error.issues[0].message] } };
    if (!(await reviewCredential(credentialId, name.data))) return { errors: { name: ["Another credential already has this name."] } };
    await log(admin, "credential_reviewed", { type: "credential", id: credentialId, label: name.data });
    revalidatePath("/admin/catalogue");
    return { ok: true, message: "Credential reviewed. It is now suggested to everyone." };
}

export const setCredentialActiveAction = async (credentialId: number, active: boolean, _state: FormState): Promise<FormState> => {
    const admin = await currentAdmin();
    if (!(await setCredentialActive(credentialId, !!active))) return { message: "Unknown credential." };
    await log(admin, active ? "credential_restored" : "credential_retired", { type: "credential", id: credentialId, label: await credentialName(credentialId) });
    revalidatePath("/admin/catalogue");
    return { ok: true, message: active ? "Credential restored." : "Credential retired from suggestions." };
}

const resourceSchema = z.object({
    kind: z.enum(["skill", "credential", "experience"], { error: "Choose what it helps with." }),
    targetId: z.coerce.number().int().default(0),
    title: z.string().trim().min(3, "Enter the resource's title.").max(150, "Use at most 150 characters."),
    provider: z.string().trim().max(100, "Use at most 100 characters.").default(""),
    format: z.string().trim().max(60, "Use at most 60 characters.").default(""),
    cost: z.string().trim().max(60, "Use at most 60 characters.").default(""),
    url: z.string().trim().max(500, "Use a shorter link.").default("")
        .refine((value) => value === "" || /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(value), "Enter a full link starting with http:// or https://."),
    hours: z.union([z.literal("").transform(() => null), z.coerce.number().int("Use whole hours.").min(1, "At least 1 hour.").max(1000, "At most 1,000 hours.")])
        .default(null),
    reviewed: z.literal("on").optional(),
}).superRefine((resource, ctx) => {
    if (resource.kind !== "experience" && !resource.targetId) ctx.addIssue({ code: "custom", message: "Choose the skill or credential.", path: ["targetId"] });
});

export const saveResourceAction = async (id: number | null, _state: FormState, formData: FormData): Promise<FormState> => {
    const admin = await currentAdmin();
    const values = formValues(formData);
    const parsed = resourceSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values, message: "Check the highlighted fields." };
    const { kind, targetId, reviewed, ...rest } = parsed.data;
    const saved = await saveResource({
        ...rest, kind, reviewed: reviewed === "on",
        skillId: kind === "skill" ? targetId : null, credentialId: kind === "credential" ? targetId : null,
    }, id ?? undefined);
    if (!saved.ok) {
        if (saved.reason === "invalid_target") return { errors: { targetId: ["Choose a skill or credential from the list."] }, values };
        if (saved.reason === "duplicate") return { errors: { title: ["A resource with this title already exists for that target."] }, values };
        return { message: "This resource was already removed." };
    }
    await log(admin, "resource_saved", { type: "resource", id: saved.id, label: rest.title }, id ? "Edited" : "Added");
    revalidatePath("/admin/catalogue");
    return { ok: true, message: "Resource saved." };
}

export const deleteResourceAction = async (id: number, _state: FormState): Promise<FormState> => {
    const admin = await currentAdmin();
    if (!(await deleteResource(id))) return { message: "This resource was already removed." };
    await log(admin, "resource_removed", { type: "resource", id, label: `Resource #${id}` });
    revalidatePath("/admin/catalogue");
    return { ok: true, message: "Resource removed. Plans that used it keep their steps." };
}

const weight = z.coerce.number({ error: "Enter a number." }).int("Use whole numbers.").min(0, "Use 0 or more.").max(100, "Use 100 or less.");
const weightsSchema = z.object({ skills: weight, cred: weight, exp: weight, pref: weight })
    .refine((w) => w.skills + w.cred + w.exp + w.pref === 100, { message: "The four weights must add up to 100.", path: ["skills"] })
    .refine((w) => w.skills > 0, { message: "Skills must count for something.", path: ["skills"] });

export const saveMatchWeightsAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const admin = await currentAdmin();
    if (await weightsFrozenAt()) return { message: "The weights are frozen for the evaluation. Unfreeze them first (only possible before any case is made)." };
    const parsed = weightsSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(formData), message: parsed.error.issues[0].message };
    await saveMatchWeights(parsed.data);
    const w = parsed.data;
    await log(admin, "match_weights_changed", { type: "settings", label: "Match weights" },
        `Skills ${w.skills}, credentials ${w.cred}, experience ${w.exp}, preferences ${w.pref}`);
    revalidatePath("/", "layout");
    return { ok: true, message: "Match weights saved. Every score now uses them." };
}

const twoFactorPolicySchema = z.enum(["required", "optional", "off"], { error: "Choose a two-step sign-in policy." });

export const saveTwoFactorPolicyAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const admin = await currentAdmin();
    const parsed = twoFactorPolicySchema.safeParse(formData.get("policy"));
    if (!parsed.success) return { message: "Choose a valid two-step sign-in policy." };
    await setTwoFactorPolicy(parsed.data);
    await log(admin, "two_factor_policy_changed", { type: "settings", label: "Two-step sign-in" }, TWO_FACTOR_POLICY_LABELS[parsed.data]);
    revalidatePath("/admin/settings");
    revalidatePath("/settings");
    return { ok: true, message: `Two-step sign-in policy saved: ${TWO_FACTOR_POLICY_LABELS[parsed.data]}.` };
}
