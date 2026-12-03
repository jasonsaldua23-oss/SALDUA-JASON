"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fieldErrors, formValues, type FormState } from "@/lib/forms";
import { employerDetailsSchema, parseGraduateSignUp, signUpValues } from "@/lib/validation/auth";
import { submitAlumniDetails, submitEmployerDetails } from "@/lib/auth/service";
import { getCurrentUser, requestMeta } from "@/lib/auth/session";
import { homePathFor } from "@/lib/auth/guards";
import { verifyIfInvited } from "@/lib/auth/invites";
import { inviteAcceptedBy } from "@/models/invite.model";
import { markWelcomed } from "@/models/user.model";

export const submitDetailsAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const user = await getCurrentUser();
    if (!user) redirect("/login");
    if (!["onboarding", "pending", "rejected"].includes(user.status)) redirect(homePathFor(user));

    const values = formValues(formData);

    if (user.role === "employer") {
        const parsed = employerDetailsSchema.safeParse(Object.fromEntries(formData));
        if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
        const invited = !!(await inviteAcceptedBy(user.id));
        await submitEmployerDetails(user, parsed.data, { notifyAdmins: !invited });
        if (invited && (await verifyIfInvited(user, requestMeta().ip))) redirect(homePathFor({ role: "employer", status: "active" }));
    } else if (user.role === "alumni") {
        const parsed = parseGraduateSignUp(signUpValues(formData));
        if (!parsed.ok) return { errors: parsed.errors, values, message: "Some answers are missing or need a fix. They are marked below." };
        await submitAlumniDetails(user, parsed.data);
    } else {
        redirect("/feed");
    }
    redirect(homePathFor({ role: user.role, status: "pending" }));
}

export const dismissWelcomeAction = async () => {
    const user = await getCurrentUser();
    if (user) {
        await markWelcomed(user.id);
        revalidatePath("/", "layout");
    }
}
