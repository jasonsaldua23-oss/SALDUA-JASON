"use server";

// Posting jobs, saving them, applying and handling applicants.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fieldErrors, formValues, type FormState } from "@/lib/forms";
import { getCurrentUser } from "@/lib/auth/session";
import { buildSnapshot, matchFor, notifyStrongMatches } from "@/lib/jobs";
import { appUrl, sendMail } from "@/lib/mail";
import { notifyUser } from "@/lib/notify";
import { applicationStatusSchema, applySchema, jobInputFromForm, jobSchema } from "@/lib/validation/jobs";
import {
    APPLICATION_STATUSES, createJob, findApplicationById, getJob, isJobOpen, saveApplication, setApplicationStatus, setJobStatus, toggleSavedJob,
    updateJob, withdrawApplication,
} from "@/models/job.model";
import { clearJobSearches } from "@/models/jobSearch.model";
import { getEmployerDetails } from "@/models/profile.model";
import { findActiveSkill } from "@/models/skill.model";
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
const NOT_VERIFIED: FormState = { message: "Career services needs to verify your account first." };

export const saveJobAction = async (jobId: number | null, _state: FormState, formData: FormData): Promise<FormState> => {
    const user = await signedIn();
    if (user.status !== "active") return NOT_VERIFIED;
    if (user.role !== "employer") return { message: "Only employers can post jobs." };

    const input = jobInputFromForm(formData);
    input.orgName = (await getEmployerDetails(user.id))?.orgName ?? input.orgName;
    const parsed = jobSchema.safeParse(input);
    const values = formValues(formData);
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values, message: "Check the highlighted fields." };
    const skillChecks = await Promise.all(parsed.data.skills.map((skill) => findActiveSkill(skill.skillId)));
    if (skillChecks.some((found) => !found)) return { errors: { skills: ["Choose skills from the list."] }, values };

    let id = jobId;
    if (id === null) {
        id = await createJob(user.id, parsed.data);
        await notifyStrongMatches(id);
    } else if (!(await updateJob(id, user.id, parsed.data))) {
        return { message: "You can only edit jobs you posted." };
    }
    refresh();
    redirect(`/jobs/${id}`);
}

export const setJobStatusAction = async (jobId: number, status: "open" | "closed", _state: FormState): Promise<FormState> => {
    const user = await signedIn();
    if (user.status !== "active") return NOT_VERIFIED;
    if (user.role !== "employer") return { message: "Only employers can manage job postings." };
    if (status !== "open" && status !== "closed") return { message: "Unknown job status." };
    if (!(await setJobStatus(jobId, user.id, status))) return { message: "You can only change jobs you posted." };
    refresh();
    return { ok: true, message: status === "closed" ? "Job closed to new applications." : "Job reopened." };
}

export const toggleSaveJobAction = async (jobId: number, _state: FormState): Promise<FormState> => {
    const user = await signedIn();
    if (user.role !== "alumni") return { message: "Only alumni can save jobs." };
    const job = await getJob(jobId);
    if (!job || job.hiddenAt) return { message: "This job is no longer available." };
    const saved = await toggleSavedJob(user.id, jobId);
    revalidatePath("/jobs", "layout");
    revalidatePath("/career");
    return { ok: true, message: saved ? "Saved." : "Removed from saved jobs." };
}

export const clearJobSearchHistoryAction = async (_state: FormState): Promise<FormState> => {
    const user = await signedIn();
    if (user.role !== "alumni") return { message: "Only graduates can manage job search history." };
    await clearJobSearches(user.id);
    revalidatePath("/jobs");
    return { ok: true, message: "Search history cleared." };
}

export const applyAction = async (jobId: number, _state: FormState, formData: FormData): Promise<FormState> => {
    const user = await signedIn();
    if (user.status !== "active") return NOT_VERIFIED;
    if (user.role !== "alumni") return { message: "Only alumni can apply for jobs." };
    const job = await getJob(jobId);
    if (!job || !isJobOpen(job)) return { message: "This job is no longer taking applications." };
    if (job.posterId === user.id) return { message: "You cannot apply to your own job." };

    const parsed = applySchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(formData) };

    const match = await matchFor(user.id, job);
    // Fix: repeated clicks cannot overwrite an active application or send duplicate alerts.
    if (!(await saveApplication(job.id, user.id, parsed.data.note, await buildSnapshot(user, match)))) {
        return { message: "You already have an active application for this job." };
    }
    await notifyUser(job.posterId, { type: "application_received", actorId: user.id, entityType: "job", entityId: job.id, data: { title: job.title } });
    const poster = await findUserById(job.posterId);
    if (poster) {
        await sendMail({
            to: poster.email,
            subject: `New applicant for ${job.title}`,
            text: `${user.firstName} ${user.lastName} applied to ${job.title}.\n\nReview applicants: ${appUrl()}/jobs/${job.id}/applicants`,
        });
    }
    refresh();
    redirect("/applications?applied=1");
}

export const withdrawApplicationAction = async (applicationId: number, _state: FormState): Promise<FormState> => {
    const user = await signedIn();
    if (!(await withdrawApplication(applicationId, user.id))) return { message: "This application is not active." };
    refresh();
    return { ok: true, message: "Application withdrawn. The employer no longer sees your details." };
}

export const setApplicationStatusAction = async (applicationId: number, _state: FormState, formData: FormData): Promise<FormState> => {
    const user = await signedIn();
    const application = await findApplicationById(applicationId);
    const job = application ? await getJob(application.jobId) : undefined;
    if (!application || !job || application.withdrawnAt) return { message: "This application is no longer active." };
    if (job.posterId !== user.id && !(user.role === "admin" && user.status === "active")) return { message: "Only the person who posted the job can update applicants." };

    const parsed = applicationStatusSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(formData) };
    await setApplicationStatus(applicationId, parsed.data.status, parsed.data.message);

    const statusWord = APPLICATION_STATUSES[parsed.data.status];
    await notifyUser(application.applicantId, { type: "application_status", actorId: user.id, entityType: "job", entityId: job.id, data: { title: job.title, status: parsed.data.status } });
    const applicant = await findUserById(application.applicantId);
    if (applicant) {
        await sendMail({
            to: applicant.email,
            subject: `Your application to ${job.title}: ${statusWord}`,
            text: [
                `Hi ${applicant.firstName},`, "",
                `${job.orgName} updated your application to ${job.title}: ${statusWord}.`,
                ...(parsed.data.message ? ["", `Their message: "${parsed.data.message}"`] : []),
                "", `See your applications: ${appUrl()}/applications`,
            ].join("\n"),
        });
    }
    refresh();
    return { ok: true, message: `Status set to ${statusWord}. ${applicant?.firstName ?? "The applicant"} was notified.` };
}
