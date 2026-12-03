"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { fieldErrors, formValues, safeNextPath, type FormState } from "@/lib/forms";
import { changePasswordSchema, forgotPasswordSchema, loginSchema, resetPasswordSchema, signupSchema } from "@/lib/validation/auth";
import { authenticate, changePassword, registerUser, requestPasswordReset, resetPasswordWithToken, sendVerificationEmail } from "@/lib/auth/service";
import {
    clearDeviceCookie, clearSignInCookie, currentSessionHash, deviceToken, endSession, getCurrentUser, rememberDevice, requestMeta,
    setSignInCookie, signInToken, startSession,
} from "@/lib/auth/session";
import { homePathFor, isPastSignUp } from "@/lib/auth/guards";
import { RESET_PASSWORD_TOKEN_MINUTES, TRUSTED_DEVICE_DAYS } from "@/lib/auth/policy";
import {
    checkSignInCode, forgetTrustedDevices, getTwoFactorPolicy, isTrustedDevice, isTwoFactorRequiredForUser,
    resendSignInCode, startSignInChallenge, updateUserTwoFactor,
} from "@/lib/auth/two-factor";
import { recordAudit } from "@/lib/audit";
import { ROLE_LABELS } from "@/lib/constants";
import { deleteAccount } from "@/lib/my-data";
import { lockEmail } from "@/models/loginAttempt.model";
import { findUserById } from "@/models/user.model";

const PASSWORD_FIELDS = ["password", "confirmPassword", "currentPassword"];

export const signupAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const values = formValues(formData, PASSWORD_FIELDS);
    const parsed = signupSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

    const result = await registerUser(parsed.data);
    if (!result.ok) return { errors: { email: ["An account with this email already exists. Sign in instead."] }, values };

    await recordAudit({ action: "account_created", actor: result.user, details: ROLE_LABELS[result.user.role], ip: requestMeta().ip });
    await startSession(result.user.id);
    redirect("/verify-email");
}

export const loginAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const values = formValues(formData, PASSWORD_FIELDS);
    const parsed = loginSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

    const { ip } = requestMeta();
    const result = await authenticate(parsed.data.email, parsed.data.password, ip);
    if (!result.ok) {
        const action = result.reason === "locked" ? "sign_in_locked" : result.reason === "suspended" ? "sign_in_suspended" : "sign_in_failed";
        await recordAudit({ action, actorEmail: parsed.data.email, ip });
        if (result.reason === "locked") {
            const minutes = Math.max(1, Math.ceil((result.until.getTime() - Date.now()) / 60_000));
            return { message: `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}, or reset your password.`, values };
        }
        if (result.reason === "suspended") return { message: "This account is suspended. Contact career services for help.", values };
        return { message: "That email and password do not match. Check them and try again.", values };
    }

    const user = result.user;
    const home = homePathFor(user);
    const next = isPastSignUp(user) ? safeNextPath(formData.get("next"), home) : home;

    const policy = await getTwoFactorPolicy();
    if (!isTwoFactorRequiredForUser(user, policy)) {
        await startSession(user.id);
        await recordAudit({
            action: "sign_in",
            actor: user,
            details: policy === "off" ? "Two-step sign-in disabled site-wide" : "Two-step sign-in turned off by account owner",
            ip,
        });
        redirect(next);
    }

    if (await isTrustedDevice(user.id, deviceToken())) {
        await startSession(user.id);
        await recordAudit({ action: "sign_in", actor: user, details: "Trusted device, no code needed", ip });
        redirect(next);
    }

    setSignInCookie(await startSignInChallenge(user, next));
    await recordAudit({ action: "sign_in_code_sent", actor: user, ip });
    redirect("/login/code");
}

export const verifySignInCodeAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const code = String(formData.get("code") ?? "").replace(/[\s-]/g, "");
    if (!/^\d{6}$/.test(code)) return { errors: { code: ["Enter the 6-digit code from the email."] } };

    const { ip } = requestMeta();
    const result = await checkSignInCode(signInToken(), code);
    if (!result.ok) {
        if (result.reason === "wrong") {
            await recordAudit({ action: "sign_in_code_failed", actor: await findUserById(result.userId), ip });
            const tries = result.attemptsLeft === 1 ? "1 try" : `${result.attemptsLeft} tries`;
            return { errors: { code: [`That code is not right. ${tries} left.`] } };
        }
        if (result.reason === "blocked") {
            const blockedUser = await findUserById(result.userId);
            if (blockedUser) await lockEmail(blockedUser.email, ip);
            await recordAudit({ action: "sign_in_code_blocked", actor: blockedUser, ip });
        }
        clearSignInCookie();
        redirect("/login?code=expired");
    }

    clearSignInCookie();
    const user = await findUserById(result.userId);
    if (!user || user.status === "suspended") redirect("/login");

    await startSession(user.id);
    const trust = formData.get("trust") === "on";
    if (trust) await rememberDevice(user.id);
    await recordAudit({ action: "sign_in", actor: user, details: trust ? `Code confirmed, device trusted for ${TRUSTED_DEVICE_DAYS} days` : "Code confirmed", ip });
    redirect(result.nextPath);
}

export const resendSignInCodeAction = async (_state: FormState): Promise<FormState> => {
    const token = signInToken();
    const result = await resendSignInCode(token);
    if (!result.ok) {
        if (result.reason === "wait") return { message: `Please wait ${result.retryInSeconds} seconds before asking for another code.` };
        clearSignInCookie();
        redirect("/login?code=expired");
    }
    setSignInCookie(token!);
    await recordAudit({ action: "sign_in_code_sent", actor: await findUserById(result.userId), details: "New code asked for", ip: requestMeta().ip });
    return { ok: true, message: "We sent a new code. Codes in earlier emails no longer work." };
}

export const logoutAction = async () => {
    const user = await getCurrentUser();
    if (user) await recordAudit({ action: "sign_out", actor: user, ip: requestMeta().ip });
    await endSession();
    redirect("/login");
}

export const resendVerificationAction = async (_state: FormState): Promise<FormState> => {
    const user = await getCurrentUser();
    if (!user) redirect("/login");
    if (user.status !== "unverified_email") redirect(homePathFor(user));

    const result = await sendVerificationEmail(user);
    if (!result.ok) return { message: `Please wait ${result.retryInSeconds} seconds before asking for another link.` };
    return { ok: true, message: `We sent a new link to ${user.email}.` };
}

export const forgotPasswordAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const values = formValues(formData);
    const parsed = forgotPasswordSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

    await requestPasswordReset(parsed.data.email);
    return {
        ok: true,
        message: `If an account uses ${parsed.data.email}, we sent it a link to reset the password. The link works for ${RESET_PASSWORD_TOKEN_MINUTES} minutes.`,
    };
}

export const resetPasswordAction = async (token: string, _state: FormState, formData: FormData): Promise<FormState> => {
    const parsed = resetPasswordSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error) };

    if (!(await resetPasswordWithToken(token, parsed.data.password, requestMeta().ip))) {
        return { message: "This link has expired or was already used. Ask for a new one." };
    }
    redirect("/login?reset=1");
}

export const changePasswordAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const user = await getCurrentUser();
    if (!user) redirect("/login");

    const parsed = changePasswordSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error) };

    const { ip } = requestMeta();
    const changed = await changePassword(user.id, parsed.data.currentPassword, parsed.data.password, currentSessionHash(), deviceToken(), ip);
    if (!changed.ok) {
        if (changed.reason === "locked") {
            const minutes = Math.max(1, Math.ceil((changed.until.getTime() - Date.now()) / 60_000));
            return { message: `Too many failed password attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}, or reset your password.` };
        }
        return { errors: { currentPassword: ["That is not your current password."] } };
    }
    await recordAudit({ action: "password_changed", actor: user, ip });
    return { ok: true, message: "Password changed. You were signed out on your other devices." };
}

export const deleteAccountAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const user = await getCurrentUser();
    if (!user) redirect("/login");
    const password = String(formData.get("password") ?? "");
    if (String(formData.get("confirm") ?? "").trim().toUpperCase() !== "DELETE") return { errors: { confirm: ["Type DELETE to confirm."] } };
    if (!password) return { errors: { password: ["Enter your password."] } };

    const result = await deleteAccount(user, password, requestMeta().ip);
    if (result === "locked") return { message: "Too many failed password attempts. Wait a few minutes before trying again, or reset your password." };
    if (result === "wrong_password") return { errors: { password: ["That password is not right."] } };
    if (result === "last_admin") return { message: "Skillbridge needs at least one career services account. Add another one before deleting yours." };
    await endSession();
    clearDeviceCookie();
    redirect("/?account=deleted");
}

export const forgetDevicesAction = async (_state: FormState): Promise<FormState> => {
    const user = await getCurrentUser();
    if (!user) redirect("/login");

    await forgetTrustedDevices(user.id);
    clearDeviceCookie();
    await recordAudit({ action: "devices_forgotten", actor: user, ip: requestMeta().ip });
    revalidatePath("/settings");
    return { ok: true, message: "Done. Every device, this one too, will ask for a sign-in code next time." };
}

export const setTwoFactorAction = async (enabled: boolean, _state: FormState, formData: FormData): Promise<FormState> => {
    const user = await getCurrentUser();
    if (!user) redirect("/login");

    const { ip } = requestMeta();
    const currentPassword = String(formData.get("currentPassword") ?? "");
    const result = await updateUserTwoFactor(user.id, enabled, currentPassword, ip);
    if (!result.ok) {
        if (result.reason === "policy_required") return { message: "Two-step sign-in is required for all accounts by career services." };
        if (result.reason === "policy_off") return { message: "Two-step sign-in is currently turned off site-wide by career services." };
        if (result.reason === "missing_password") return { errors: { currentPassword: ["Enter your current password to turn off two-step sign-in."] } };
        if (result.reason === "locked") {
            const minutes = Math.max(1, Math.ceil((result.until.getTime() - Date.now()) / 60_000));
            return { message: `Too many failed password attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}, or reset your password.` };
        }
        return { errors: { currentPassword: ["That is not your current password."] } };
    }
    await recordAudit({ action: enabled ? "two_factor_enabled" : "two_factor_disabled", actor: user, ip });
    revalidatePath("/settings");
    return {
        ok: true,
        message: enabled ? "Two-step sign-in is now on for your account." : "Two-step sign-in is now off for your account.",
    };
}
