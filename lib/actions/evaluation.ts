"use server";

import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { recordAudit, type AuditAction, type AuditTarget } from "@/lib/audit";
import { homePathFor, isPastSignUp } from "@/lib/auth/home";
import { getCurrentUser, requestMeta } from "@/lib/auth/session";
import { understandingQuestions } from "@/lib/evaluation";
import { fieldErrors, formValues, type FormState } from "@/lib/forms";
import { matchFor } from "@/lib/jobs";
import type { MatchStatus } from "@/lib/matching";
import {
    countCases, createCases, getCaseForReview, hasResearchConsent, listCheckAnswers, saveFeedback, saveReviewerRatings, saveUnderstandingCheck,
    setResearchConsent, setWeightsFrozen, weightsFrozenAt,
} from "@/models/evaluation.model";
import { getJob } from "@/models/job.model";
import type { IUser } from "@/models/user.model";

const log = (actor: IUser, action: AuditAction, target?: AuditTarget, details?: string) =>
    recordAudit({ action, actor, target, details, ip: requestMeta().ip });

const graduate = async () => {
    const user = await getCurrentUser();
    if (!user) redirect("/login");
    if (user.role !== "alumni") notFound();
    if (!isPastSignUp(user)) redirect(homePathFor(user));
    return user;
}

const careerServices = async () => {
    const user = await getCurrentUser();
    if (!user || user.role !== "admin" || user.status !== "active") notFound();
    return user;
}

const reviewer = async () => {
    const user = await getCurrentUser();
    if (!user || user.role !== "reviewer" || user.status !== "active") notFound();
    return user;
}

export const setResearchConsentAction = async (consent: boolean, _state: FormState): Promise<FormState> => {
    const user = await graduate();
    if (user.status !== "active") return { message: "You can take part in the evaluation once career services verifies your account." };
    if (!(await setResearchConsent(user.id, !!consent))) return { ok: true };
    await log(user, consent ? "research_consent_given" : "research_consent_withdrawn", { type: "user", id: user.id, label: `${user.firstName} ${user.lastName}` });
    revalidatePath("/", "layout");
    return {
        ok: true,
        message: consent ? "Thank you for taking part. Your answers are used only in totals." : "You have left the evaluation. Your case and answers are no longer used.",
    };
}

export type CheckState = FormState & { results?: { key: string, label: string, answer: MatchStatus, actual: MatchStatus, correct: boolean }[] };

const ANSWER = z.enum(["met", "unmet", "unknown"], { error: "Choose an answer." });

export const submitUnderstandingCheckAction = async (jobId: number, _state: CheckState, formData: FormData): Promise<CheckState> => {
    const user = await graduate();
    if (user.status !== "active") return { message: "You can take part in the evaluation once career services verifies your account." };
    if (!(await hasResearchConsent(user.id))) return { message: "Join the evaluation in Settings first." };
    const job = await getJob(jobId);
    if (!job || job.hiddenAt) return { message: "This job is no longer available." };
    if ((await listCheckAnswers(user.id, jobId)).length > 0) return { message: "You have already answered the check for this job." };

    const questions = understandingQuestions(await matchFor(user.id, job), `${user.id}:${jobId}`);
    const errors: Record<string, string[]> = {};
    const answers = questions.map((question) => {
        const parsed = ANSWER.safeParse(formData.get(`answer:${question.key}`));
        if (!parsed.success) errors[`answer:${question.key}`] = ["Choose met, not met or unknown."];
        return { key: question.key, label: question.label, answer: (parsed.data ?? "unknown") as MatchStatus, actual: question.actual };
    });
    if (Object.keys(errors).length) return { errors, values: formValues(formData), message: "Answer every question." };

    await saveUnderstandingCheck(user.id, jobId, answers);
    revalidatePath("/career");
    revalidatePath(`/jobs/${jobId}`);
    revalidatePath("/admin/evaluation");
    return { ok: true, results: answers.map((a) => ({ ...a, correct: a.answer === a.actual })) };
}

const likert = z.coerce.number({ error: "Choose an answer." }).int().min(1, "Choose an answer.").max(4, "Choose an answer.");
const feedbackSchema = z.object({
    q1: likert, q2: likert, q3: likert, q4: likert, q5: likert, q6: likert,
    comment: z.string().trim().max(1000, "Use at most 1,000 characters.").default(""),
});

export const submitFeedbackAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const user = await graduate();
    if (user.status !== "active") return { message: "You can take part in the evaluation once career services verifies your account." };
    if (!(await hasResearchConsent(user.id))) return { message: "Join the evaluation in Settings first." };
    const parsed = feedbackSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(formData), message: "Answer every statement." };
    if (!(await saveFeedback(user.id, parsed.data))) return { message: "You have already sent your feedback. Thank you!" };
    revalidatePath("/career", "layout");
    redirect("/career/feedback?sent=1");
}

export const setWeightsFrozenAction = async (frozen: boolean, _state: FormState): Promise<FormState> => {
    const admin = await careerServices();
    if (!frozen && (await countCases()) > 0) return { message: "Cases were already made with these weights, so they stay frozen until the evaluation ends." };
    if (!!(await weightsFrozenAt()) === !!frozen) {
        revalidatePath("/admin", "layout");
        return { ok: true };
    }
    await setWeightsFrozen(!!frozen);
    await log(admin, frozen ? "match_weights_frozen" : "match_weights_unfrozen", { type: "settings", label: "Match weights" });
    revalidatePath("/admin", "layout");
    return { ok: true, message: frozen ? "Weights frozen. They cannot change until you unfreeze them." : "Weights unfrozen. They can be changed again." };
}

export const createCasesAction = async (_state: FormState): Promise<FormState> => {
    const admin = await careerServices();
    const result = await createCases(admin.id);
    if (result.reason) return { message: result.reason };
    if (result.created > 0) await log(admin, "evaluation_cases_created", { type: "evaluation", label: "Evaluation cases" }, `${result.created} new, ${result.skipped} already had one`);
    revalidatePath("/admin/evaluation");
    return {
        ok: true,
        message: result.created ? `${result.created} case${result.created === 1 ? "" : "s"} created.` : "Every eligible graduate already has a case.",
    };
}

export const saveRatingsAction = async (caseId: number, _state: FormState, formData: FormData): Promise<FormState> => {
    const user = await reviewer();
    const found = await getCaseForReview(caseId);
    if (!found) return { message: "This case is not available any more. The graduate may have left the evaluation." };
    const ratings = new Map<number, 0 | 1>();
    const errors: Record<string, string[]> = {};
    for (const job of found.pool) {
        const value = formData.get(`relevant:${job.jobId}`);
        if (value === "1" || value === "0") ratings.set(job.jobId, value === "1" ? 1 : 0);
        else errors[`relevant:${job.jobId}`] = ["Choose yes or no."];
    }
    if (Object.keys(errors).length) return { errors, values: formValues(formData), message: "Answer yes or no for every job." };
    await saveReviewerRatings(caseId, user.id, ratings);
    await log(user, "case_rated", { type: "evaluation", id: caseId, label: `Case ${caseId}` });
    revalidatePath("/review", "layout");
    redirect("/review?saved=1");
}
