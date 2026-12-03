// Account rules: sign-up, email confirmation, sign-in, password reset and verification decisions.
import { appUrl, sendMail } from "@/lib/mail";
import { notifyUser } from "@/lib/notify";
import { ROLE_LABELS, isCommunityRole, type Role, type StaffRole } from "@/lib/constants";
import { randomToken } from "./crypto";
import { burnPasswordCheck, hashPassword, verifyPassword } from "./password";
import { RESEND_COOLDOWN_SECONDS, RESET_PASSWORD_TOKEN_MINUTES, VERIFY_EMAIL_TOKEN_HOURS } from "./policy";
import {
    findUserById, findUserRowByEmail, findUserRowById, insertUser, listAdminEmails, markEmailVerified, markSubmitted,
    setVerificationDecision, toUser, updateNames, updatePasswordHash, type IUser, type UserStatus,
} from "@/models/user.model";
import { deleteUserSessions } from "@/models/session.model";
import { consumeEmailToken, issueEmailToken, lastEmailTokenAt } from "@/models/emailToken.model";
import { lockedUntil, recordLoginAttempt } from "@/models/loginAttempt.model";
import { cancelSignInChallenges, forgetTrustedDevices } from "./two-factor";
import { recordAudit } from "@/lib/audit";
import { isUniqueViolation, tx } from "@/lib/db";
import { hasJob } from "@/lib/personal";
import type { GraduateSignUp } from "@/lib/validation/auth";
import {
    saveAlumniDetails, saveCareerPreferences, saveEmployerDetails, saveGraduateDetails, setHeadlineIfEmpty, type IEmployerDetails,
} from "@/models/profile.model";

const secondsSince = (iso: string | null) => (iso ? (Date.now() - new Date(iso).getTime()) / 1000 : Infinity);

// ---------- sign-up and email confirmation ----------

export const createAccount = async (input: {
    role: Role, firstName: string, lastName: string, email: string, password: string,
    status?: UserStatus, emailVerified?: boolean, welcome?: boolean,
}) => {
    const passwordHash = await hashPassword(input.password);
    return insertUser({ ...input, passwordHash });
}

export const registerUser = async (input: { role: "alumni" | "employer", firstName: string, lastName: string, email: string, password: string }) => {
    if (await findUserRowByEmail(input.email)) return { ok: false as const, error: "email_taken" as const };
    let userId: number;
    try {
        userId = await createAccount({ ...input, welcome: true });
    } catch (error) {
        if (isUniqueViolation(error, "users_email_key")) return { ok: false as const, error: "email_taken" as const };
        throw error;
    }
    const user = (await findUserById(userId))!;
    await sendVerificationEmail(user);
    return { ok: true as const, user };
}

export const sendVerificationEmail = async (user: IUser) => {
    const waited = secondsSince(await lastEmailTokenAt(user.id, "verify_email"));
    if (waited < RESEND_COOLDOWN_SECONDS) return { ok: false as const, retryInSeconds: Math.ceil(RESEND_COOLDOWN_SECONDS - waited) };

    const token = await issueEmailToken(user.id, "verify_email", VERIFY_EMAIL_TOKEN_HOURS * 60);
    await sendMail({
        to: user.email,
        subject: "Confirm your email for Skillbridge",
        sensitive: true,
        text: [
            `Hi ${user.firstName},`,
            "",
            "Confirm your email address to finish creating your Skillbridge account:",
            `${appUrl()}/verify-email/${token}`,
            "",
            `This link works for ${VERIFY_EMAIL_TOKEN_HOURS} hours. If you did not sign up, you can ignore this email.`,
        ].join("\n"),
    });
    return { ok: true as const };
}

export const verifyEmailWithToken = async (token: string) => tx(async () => {
    const userId = await consumeEmailToken(token, "verify_email");
    if (!userId) return undefined;
    await markEmailVerified(userId);
    return findUserById(userId);
});

// ---------- staff accounts (faculty and research reviewers) ----------

export const STAFF_LINK_HOURS = 72;

export const createStaffAccount = async (input: { role: StaffRole, firstName: string, lastName: string, email: string }) => {
    if (await findUserRowByEmail(input.email)) return { ok: false as const, error: "email_taken" as const };
    let userId: number;
    try {
        userId = await createAccount({ ...input, password: randomToken(), status: "active", emailVerified: false });
    } catch (error) {
        if (isUniqueViolation(error, "users_email_key")) return { ok: false as const, error: "email_taken" as const };
        throw error;
    }
    await sendStaffPasswordLink((await findUserById(userId))!);
    return { ok: true as const, userId };
}

export const isWaitingForPassword = (user: Pick<IUser, "role" | "emailVerifiedAt">) => !isCommunityRole(user.role) && !user.emailVerifiedAt;

export const sendStaffPasswordLink = async (user: IUser) => {
    const waited = secondsSince(await lastEmailTokenAt(user.id, "reset_password"));
    if (waited < RESEND_COOLDOWN_SECONDS) return { ok: false as const, retryInSeconds: Math.ceil(RESEND_COOLDOWN_SECONDS - waited) };
    const token = await issueEmailToken(user.id, "reset_password", STAFF_LINK_HOURS * 60);
    const what = user.role === "faculty"
        ? "As faculty you can read the graduate outcome reports and tracer results (totals only; small groups are hidden)."
        : "As a research reviewer you rate how relevant suggested jobs are for anonymous graduate profiles.";
    await sendMail({
        to: user.email,
        subject: `Your Skillbridge ${ROLE_LABELS[user.role].toLowerCase()} account`,
        sensitive: true,
        text: [
            `Hi ${user.firstName},`,
            "",
            `Career services added you to Skillbridge. ${what}`,
            "",
            "Choose your password to start:",
            `${appUrl()}/reset-password/${token}`,
            "",
            `This link works for ${STAFF_LINK_HOURS} hours and only once. After that, use "Forgot password" on the sign-in page.`,
        ].join("\n"),
    });
    return { ok: true as const };
}

// ---------- sign-in ----------

export type SignInResult =
    | { ok: true, user: IUser }
    | { ok: false, reason: "invalid" | "suspended" }
    | { ok: false, reason: "locked", until: Date };

export const authenticate = async (email: string, password: string, ip: string | null): Promise<SignInResult> => {
    const lock = await lockedUntil(email);
    if (lock && lock > new Date()) return { ok: false, reason: "locked", until: lock };

    const row = await findUserRowByEmail(email);
    const valid = row ? await verifyPassword(password, row.password_hash) : (await burnPasswordCheck(password), false);
    await recordLoginAttempt(email, ip, valid);

    if (!valid || !row) {
        const lockNow = await lockedUntil(email);
        return lockNow ? { ok: false, reason: "locked", until: lockNow } : { ok: false, reason: "invalid" };
    }
    if (row.status === "suspended") return { ok: false, reason: "suspended" };
    return { ok: true, user: toUser(row) };
}

// ---------- passwords ----------

const sendPasswordChangedNotice = (user: { email: string, first_name: string }) => sendMail({
    to: user.email,
    subject: "Your Skillbridge password was changed",
    text: [
        `Hi ${user.first_name},`,
        "",
        "The password for your Skillbridge account was just changed, and you were signed out on your other devices.",
        `If this was not you, reset your password now: ${appUrl()}/forgot-password`,
    ].join("\n"),
});

export const requestPasswordReset = async (email: string) => {
    const row = await findUserRowByEmail(email);
    if (!row || row.status === "suspended") return;
    if (secondsSince(await lastEmailTokenAt(row.id, "reset_password")) < RESEND_COOLDOWN_SECONDS) return;

    const token = await issueEmailToken(row.id, "reset_password", RESET_PASSWORD_TOKEN_MINUTES);
    await sendMail({
        to: row.email,
        subject: "Reset your Skillbridge password",
        sensitive: true,
        text: [
            `Hi ${row.first_name},`,
            "",
            "Use this link to choose a new password:",
            `${appUrl()}/reset-password/${token}`,
            "",
            `It works for ${RESET_PASSWORD_TOKEN_MINUTES} minutes and only once. If you did not ask for this, you can ignore this email.`,
        ].join("\n"),
    });
}

export const resetPasswordWithToken = async (token: string, newPassword: string, ip: string | null = null) => {
    const passwordHash = await hashPassword(newPassword);
    const row = await tx(async () => {
        const userId = await consumeEmailToken(token, "reset_password");
        if (!userId) return undefined;
        const found = await findUserRowById(userId);
        if (!found || found.status === "suspended") return undefined;

        await updatePasswordHash(userId, passwordHash);
        await deleteUserSessions(userId);
        await forgetTrustedDevices(userId);
        await cancelSignInChallenges(userId);
        await recordLoginAttempt(found.email, null, true);
        await markEmailVerified(userId);
        await recordAudit({ action: "password_reset", actor: toUser(found), ip });
        return found;
    });
    if (!row) return false;
    await sendPasswordChangedNotice(row);
    return true;
}

export type ChangePasswordResult =
    | { ok: true }
    | { ok: false, reason: "wrong_password" }
    | { ok: false, reason: "locked", until: Date };

export const changePassword = async (
    userId: number, currentPassword: string, newPassword: string, keepSessionHash?: string, keepDeviceToken?: string, ip: string | null = null,
): Promise<ChangePasswordResult> => {
    const row = await findUserRowById(userId);
    if (!row) return { ok: false, reason: "wrong_password" };
    const until = await lockedUntil(row.email);
    if (until) return { ok: false, reason: "locked", until };
    if (!(await verifyPassword(currentPassword, row.password_hash))) {
        await recordLoginAttempt(row.email, ip, false);
        return { ok: false, reason: "wrong_password" };
    }

    const passwordHash = await hashPassword(newPassword);
    await tx(async () => {
        await recordLoginAttempt(row.email, ip, true);
        await updatePasswordHash(userId, passwordHash);
        await deleteUserSessions(userId, keepSessionHash);
        await forgetTrustedDevices(userId, keepDeviceToken);
        // Fix: codes issued using the old password must not finish a new sign-in.
        await cancelSignInChallenges(userId);
    });
    await sendPasswordChangedNotice(row);
    return { ok: true };
}

// ---------- verification by career services ----------

const notifyAdminsOfRequest = async (user: IUser) => {
    for (const email of await listAdminEmails()) {
        await sendMail({
            to: email,
            subject: `Verify a new ${user.role}: ${user.firstName} ${user.lastName}`,
            text: `${user.firstName} ${user.lastName} (${user.email}) sent their details for verification.\n\nReview them: ${appUrl()}/admin/verifications`,
        });
    }
}

export const firstHeadline = ({ education, work }: Pick<GraduateSignUp, "education" | "work">) =>
    hasJob(work.employmentStatus) ? `${work.jobTitle} at ${work.employerName}` : `${education.program} graduate · aiming for ${work.careerGoal}`;

export const submitAlumniDetails = async (user: IUser, { personal, education, work }: GraduateSignUp) => {
    await tx(async () => {
        await updateNames(user.id, personal.firstName, personal.lastName);
        await saveAlumniDetails(user.id, education);
        await saveGraduateDetails(user.id, {
            birthDate: personal.birthDate, mobile: personal.mobile, location: personal.location,
            employmentStatus: work.employmentStatus, jobTitle: work.jobTitle, employerName: work.employerName, careerGoal: work.careerGoal,
        });
        await saveCareerPreferences(user.id, work.careerAreas, work.regions);
        await setHeadlineIfEmpty(user.id, firstHeadline({ education, work }));
        await markSubmitted(user.id);
    });
    await notifyAdminsOfRequest({ ...user, firstName: personal.firstName, lastName: personal.lastName });
}

export const submitEmployerDetails = async (user: IUser, details: IEmployerDetails, { notifyAdmins = true } = {}) => {
    await tx(async () => {
        await saveEmployerDetails(user.id, details);
        await markSubmitted(user.id);
    });
    if (notifyAdmins) await notifyAdminsOfRequest(user);
}

export const approveUser = async (adminId: number, userId: number) => {
    if (!(await setVerificationDecision(userId, adminId, "active"))) return false;
    const user = (await findUserById(userId))!;
    await notifyUser(userId, { type: "verified" });
    await sendMail({
        to: user.email,
        subject: "Your Skillbridge account is verified",
        text: [
            `Hi ${user.firstName},`,
            "",
            "Career services has verified your account. You can now post, connect, message and apply for jobs.",
            `${appUrl()}/feed`,
        ].join("\n"),
    });
    return true;
}

export const rejectUser = async (adminId: number, userId: number, reason: string) => {
    if (!(await setVerificationDecision(userId, adminId, "rejected", reason))) return false;
    const user = (await findUserById(userId))!;
    await sendMail({
        to: user.email,
        subject: "Please check your Skillbridge details",
        text: [
            `Hi ${user.firstName},`,
            "",
            "Career services could not verify your account yet. Their note:",
            `"${reason}"`,
            "",
            `Correct your details and send them again: ${appUrl()}/onboarding`,
        ].join("\n"),
    });
    return true;
}
