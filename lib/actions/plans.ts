"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fieldErrors, formValues, type FormState } from "@/lib/forms";
import { getCurrentUser } from "@/lib/auth/session";
import { matchFor } from "@/lib/jobs";
import { PLAN_STATUSES, type PlanStatus } from "@/lib/planner";
import { getJob } from "@/models/job.model";
import { addPlanItemToProfile, createPlan, deletePlan, setPlanItemStatus, setPlanWeeklyHours } from "@/models/plan.model";
import { isCommunityRole } from "@/lib/constants";
import { homePathFor, isPastSignUp } from "@/lib/auth/home";

const signedIn = async () => {
    const user = await getCurrentUser();
    if (!user) redirect("/login");
    if (!isPastSignUp(user) || !isCommunityRole(user.role)) redirect(homePathFor(user));
    return user;
}

const refresh = () => revalidatePath("/", "layout");

const hoursSchema = z.object({
    weeklyHours: z.coerce.number({ error: "Enter the hours you can study each week." }).int("Use whole hours.")
        .min(1, "Plan at least 1 hour a week.").max(40, "Use 40 hours or fewer."),
});

export const createPlanAction = async (jobId: number, _state: FormState, formData: FormData): Promise<FormState> => {
    const user = await signedIn();
    if (user.role !== "alumni") return { message: "Development plans are for alumni." };
    const job = await getJob(jobId);
    if (!job || job.hiddenAt) return { message: "This job is no longer available." };
    const parsed = hoursSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(formData) };

    const match = await matchFor(user.id, job);
    if (match.gaps.length === 0) return { message: "You already meet every requirement of this job, so there is nothing to plan." };
    const planId = await createPlan(user.id, job, match.gaps, parsed.data.weeklyHours);
    refresh();
    redirect(`/plans/${planId}`);
}

export const setPlanItemStatusAction = async (itemId: number, status: PlanStatus, _state: FormState): Promise<FormState> => {
    const user = await signedIn();
    if (!(status in PLAN_STATUSES) || !(await setPlanItemStatus(itemId, user.id, status))) return { message: "You can only change your own plan." };
    revalidatePath("/plans", "layout");
    revalidatePath("/career");
    revalidatePath("/admin");
    return { ok: true };
}

export const addPlanItemToProfileAction = async (itemId: number, _state: FormState): Promise<FormState> => {
    const user = await signedIn();
    if (!(await addPlanItemToProfile(itemId, user.id))) return { message: "Only finished skills and credentials can be added to your profile." };
    refresh();
    return { ok: true, message: "Added to your profile. Your job matches now include it." };
}

export const setPlanHoursAction = async (planId: number, _state: FormState, formData: FormData): Promise<FormState> => {
    const user = await signedIn();
    const parsed = hoursSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(formData) };
    if (!(await setPlanWeeklyHours(planId, user.id, parsed.data.weeklyHours))) return { message: "You can only change your own plan." };
    revalidatePath("/plans", "layout");
    revalidatePath("/career");
    return { ok: true, message: "Target dates updated." };
}

export const deletePlanAction = async (planId: number, _state: FormState): Promise<FormState> => {
    const user = await signedIn();
    if (!(await deletePlan(planId, user.id))) return { message: "You can only delete your own plan." };
    refresh();
    redirect("/plans");
}
