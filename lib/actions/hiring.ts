"use server";

// Role-only actions: employers invite graduates to apply; graduates choose whether employers can find them.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/lib/forms";
import { getCurrentUser } from "@/lib/auth/session";
import { appUrl, sendMail } from "@/lib/mail";
import { notifyUser } from "@/lib/notify";
import { inviteToApply, isOpenToWork, listActiveApplicantIds, setOpenToWork } from "@/models/hiring.model";
import { getJob, isJobOpen } from "@/models/job.model";
import { findUserById } from "@/models/user.model";
import { isCommunityRole } from "@/lib/constants";
import { homePathFor, isPastSignUp } from "@/lib/auth/home";

const signedIn = async () => {
    const user = await getCurrentUser();
    if (!user) redirect("/login");
    if (!isPastSignUp(user) || !isCommunityRole(user.role)) redirect(homePathFor(user));
    return user;
}

export const inviteToApplyAction = async (jobId: number, alumniId: number, _state: FormState): Promise<FormState> => {
    const user = await signedIn();
    if (user.role !== "employer") return { message: "Only employers can invite graduates to apply." };
    if (user.status !== "active") return { message: "Career services needs to verify your organization first." };
    const job = await getJob(Number(jobId));
    if (!job || job.posterId !== user.id) return { message: "You can invite people only to your own jobs." };
    if (!isJobOpen(job)) return { message: "This job is not taking applications." };
    const person = await findUserById(Number(alumniId));
    if (!person || person.role !== "alumni" || person.status !== "active" || !(await isOpenToWork(person.id))) {
        return { message: "This graduate is not open to invitations right now." };
    }
    if ((await listActiveApplicantIds(job.id)).has(person.id)) return { message: `${person.firstName} has already applied.` };
    if (!(await inviteToApply(job.id, person.id, user.id))) return { message: `You already invited ${person.firstName} to this job.` };

    await notifyUser(person.id, { type: "job_invite", actorId: user.id, entityType: "job", entityId: job.id, data: { title: job.title, org: job.orgName } });
    await sendMail({
        to: person.email,
        subject: `${job.orgName} invites you to apply: ${job.title}`,
        text: [
            `Hi ${person.firstName},`, "",
            `${user.firstName} ${user.lastName} of ${job.orgName} saw your Skillbridge profile and invites you to apply for ${job.title}.`, "",
            `See the job and your match: ${appUrl()}/jobs/${job.id}`, "",
            "You get invitations because you are open to opportunities. You can turn this off on your My career page.",
        ].join("\n"),
    });
    revalidatePath("/hiring", "layout");
    return { ok: true, message: `Invitation sent to ${person.firstName}.` };
}

export const setOpenToWorkAction = async (open: boolean, _state: FormState): Promise<FormState> => {
    const user = await signedIn();
    if (user.role !== "alumni") return { message: "This is for graduates." };
    if (user.status !== "active") return { message: "Career services needs to verify your account first." };
    await setOpenToWork(user.id, !!open);
    revalidatePath("/", "layout");
    return { ok: true, message: open ? "Employers can now find you and invite you to apply." : "Employers can no longer find you in candidate searches." };
}
