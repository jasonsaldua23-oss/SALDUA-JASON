"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fieldErrors, formValues, type FormState } from "@/lib/forms";
import { homePathFor } from "@/lib/auth/guards";
import { isCommunityRole } from "@/lib/constants";
import { getCurrentUser } from "@/lib/auth/session";
import { deleteUpload, saveImageUpload } from "@/lib/files";
import { employerDetailsSchema, myDetailsSchema } from "@/lib/validation/auth";
import {
    aboutSchema, certificationSchema, educationSchema, experienceSchema, introSchema, optionalIdSchema, preferencesSchema,
    projectSchema, skillSchema,
} from "@/lib/validation/profile";
import { deleteCertification, findCertification, saveCertification } from "@/models/certification.model";
import { removeEvidence } from "@/lib/evidence";
import { resetEvidence } from "@/models/evidence.model";
import { deleteEducation, saveEducation } from "@/models/education.model";
import { deleteExperience, saveExperience } from "@/models/experience.model";
import {
    saveCareerPreferences, saveEmployerDetails, saveGraduateDetails, setNoneYet, setProfileImage, updateAbout, updateIntro,
} from "@/models/profile.model";
import { deleteProject, saveProject } from "@/models/project.model";
import { findActiveSkill, removeUserSkill, setUserSkill } from "@/models/skill.model";

const SAVED: FormState = { ok: true, message: "Saved." };
const NOT_YOURS: FormState = { message: "This entry no longer exists. Reload the page and try again." };

const currentMember = async () => {
    const user = await getCurrentUser();
    if (!user) redirect("/login");
    if (user.status === "unverified_email" || user.status === "onboarding" || !isCommunityRole(user.role)) redirect(homePathFor(user));
    return user;
}

const refresh = () => revalidatePath("/", "layout");
const idFrom = (formData: FormData) => optionalIdSchema.safeParse(formData.get("id") ?? undefined);

export const saveIntroAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const user = await currentMember();
    const parsed = introSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(formData) };
    await updateIntro(user.id, parsed.data);
    refresh();
    return SAVED;
}

export const saveAboutAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const user = await currentMember();
    const parsed = aboutSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(formData) };
    await updateAbout(user.id, parsed.data.about);
    refresh();
    return SAVED;
}

export const saveOrganizationAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const user = await currentMember();
    if (user.role !== "employer") return { message: "Only employer accounts have an organization." };
    const parsed = employerDetailsSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(formData) };
    await saveEmployerDetails(user.id, parsed.data);
    refresh();
    return SAVED;
}

export const uploadImageAction = async (kind: "photo" | "banner", _state: FormState, formData: FormData): Promise<FormState> => {
    const user = await currentMember();
    const upload = await saveImageUpload(formData.get("image"), user.id, kind);
    if (!upload.ok) return { errors: { image: [upload.error] } };
    await deleteUpload(await setProfileImage(user.id, kind, upload.id));
    refresh();
    return { ok: true, message: kind === "photo" ? "Photo updated." : "Cover image updated." };
}

export const removeImageAction = async (kind: "photo" | "banner", _state: FormState): Promise<FormState> => {
    const user = await currentMember();
    await deleteUpload(await setProfileImage(user.id, kind, null));
    refresh();
    return { ok: true, message: kind === "photo" ? "Photo removed." : "Cover image removed." };
}

export const saveExperienceAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const user = await currentMember();
    const id = idFrom(formData);
    const parsed = experienceSchema.safeParse(Object.fromEntries(formData));
    if (!id.success) return NOT_YOURS;
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(formData) };
    if (!(await saveExperience(user.id, parsed.data, id.data))) return NOT_YOURS;
    await setNoneYet(user.id, "experience", false);
    refresh();
    return SAVED;
}

export const deleteExperienceAction = async (id: number, _state: FormState): Promise<FormState> => {
    const user = await currentMember();
    if (!(await deleteExperience(user.id, id))) return NOT_YOURS;
    refresh();
    return { ok: true, message: "Removed." };
}

export const saveEducationAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const user = await currentMember();
    const id = idFrom(formData);
    const parsed = educationSchema.safeParse(Object.fromEntries(formData));
    if (!id.success) return NOT_YOURS;
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(formData) };
    if (!(await saveEducation(user.id, parsed.data, id.data))) return NOT_YOURS;
    refresh();
    return SAVED;
}

export const deleteEducationAction = async (id: number, _state: FormState): Promise<FormState> => {
    const user = await currentMember();
    if (!(await deleteEducation(user.id, id))) return NOT_YOURS;
    refresh();
    return { ok: true, message: "Removed." };
}

export const saveProjectAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const user = await currentMember();
    const id = idFrom(formData);
    const parsed = projectSchema.safeParse(Object.fromEntries(formData));
    if (!id.success) return NOT_YOURS;
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(formData) };
    if (!(await saveProject(user.id, parsed.data, id.data))) return NOT_YOURS;
    refresh();
    return SAVED;
}

export const deleteProjectAction = async (id: number, _state: FormState): Promise<FormState> => {
    const user = await currentMember();
    if (!(await deleteProject(user.id, id))) return NOT_YOURS;
    refresh();
    return { ok: true, message: "Removed." };
}

export const saveCertificationAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const user = await currentMember();
    const id = idFrom(formData);
    const parsed = certificationSchema.safeParse(Object.fromEntries(formData));
    if (!id.success) return NOT_YOURS;
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(formData) };

    const before = id.data === undefined ? undefined : await findCertification(user.id, id.data);
    const result = await saveCertification(user.id, parsed.data, id.data);
    if (result === "duplicate") return { errors: { name: ["You already listed this certificate or licence."] }, values: formValues(formData) };
    if (result === "not_found") return NOT_YOURS;
    if (id.data !== undefined && before) {
        const after = await findCertification(user.id, id.data);
        const changed = !after || before.credentialId !== after.credentialId || before.issuer !== after.issuer
            || before.issuedMonth !== after.issuedMonth || before.expiresMonth !== after.expiresMonth
            || before.credentialRef !== after.credentialRef || before.url !== after.url;
        if (changed) await resetEvidence(id.data);
    }
    await setNoneYet(user.id, "certifications", false);
    refresh();
    return SAVED;
}

export const deleteCertificationAction = async (id: number, _state: FormState): Promise<FormState> => {
    const user = await currentMember();
    await removeEvidence(user.id, id);
    if (!(await deleteCertification(user.id, id))) return NOT_YOURS;
    refresh();
    return { ok: true, message: "Removed." };
}

export const setNoneYetAction = async (section: "experience" | "certifications", none: boolean, _state: FormState): Promise<FormState> => {
    const user = await currentMember();
    await setNoneYet(user.id, section, none);
    refresh();
    return { ok: true };
}

export const saveSkillAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const user = await currentMember();
    const parsed = skillSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(formData) };
    if (!(await findActiveSkill(parsed.data.skillId))) return { errors: { skillId: ["Choose a skill from the list."] } };
    await setUserSkill(user.id, parsed.data.skillId, parsed.data.level);
    refresh();
    return SAVED;
}

export const removeSkillAction = async (skillId: number, _state: FormState): Promise<FormState> => {
    const user = await currentMember();
    if (!(await removeUserSkill(user.id, skillId))) return NOT_YOURS;
    refresh();
    return { ok: true, message: "Removed." };
}

export const savePreferencesAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const user = await currentMember();
    const parsed = preferencesSchema.safeParse({ careerAreas: formData.getAll("careerAreas"), regions: formData.getAll("regions") });
    if (!parsed.success) return { message: "Choose from the lists shown." };
    await saveCareerPreferences(user.id, parsed.data.careerAreas, parsed.data.regions);
    refresh();
    return SAVED;
}

export const saveMyDetailsAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const user = await currentMember();
    if (user.role !== "alumni") return { message: "Only graduates keep these details." };

    const values = formValues(formData);
    const parsed = myDetailsSchema().safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

    await saveGraduateDetails(user.id, parsed.data);
    refresh();
    return { ok: true, message: "Your details are saved." };
}
