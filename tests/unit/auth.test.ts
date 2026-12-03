import { describe, expect, it } from "vitest";
import { run } from "@/lib/db";
import { listOutbox } from "@/lib/mail";
import { sha256 } from "@/lib/auth/crypto";
import { LOCKOUT_ATTEMPTS } from "@/lib/auth/policy";
import {
    approveUser, authenticate, changePassword, createAccount, registerUser, rejectUser, requestPasswordReset,
    resetPasswordWithToken, sendVerificationEmail, submitAlumniDetails, submitEmployerDetails, verifyEmailWithToken,
} from "@/lib/auth/service";
import { minutesAgo } from "@/lib/time";
import { findSessionUser, insertSession } from "@/models/session.model";
import { findUserById } from "@/models/user.model";
import { GOOD_PASSWORD, graduateSignUp, linkTokenFor, statusOf, uniqueEmail } from "./helpers";

const register = async (role: "alumni" | "employer" = "alumni", email = uniqueEmail()) => {
    const result = await registerUser({ role, firstName: "Pia", lastName: "Aquino", email, password: GOOD_PASSWORD });
    if (!result.ok) throw new Error("registration failed");
    return result.user;
}

const makeAdmin = async () => {
    const id = await createAccount({ role: "admin", firstName: "Career", lastName: "Services", email: uniqueEmail("admin"), password: GOOD_PASSWORD, status: "active", emailVerified: true });
    return (await findUserById(id))!;
}

const verifiedAndSubmitted = async () => {
    const user = await register("alumni");
    await verifyEmailWithToken(await linkTokenFor(user.email, "verify-email"));
    await submitAlumniDetails((await findUserById(user.id))!, graduateSignUp());
    return (await findUserById(user.id))!;
}

describe("sign-up and email confirmation", () => {
    it("creates an unconfirmed account and emails a confirmation link", async () => {
        const user = await register();
        expect(user.status).toBe("unverified_email");
        const [email] = await listOutbox(user.email);
        expect(email.subject).toBe("Confirm your email for Skillbridge");
        expect(email.bodyText).toMatch(/http:\/\/localhost:3000\/verify-email\/\S+/);
    });

    it("refuses a second account with the same email, in any letter case", async () => {
        const email = uniqueEmail();
        await register("alumni", email);
        const again = await registerUser({ role: "alumni", firstName: "A", lastName: "B", email: email.toUpperCase(), password: GOOD_PASSWORD });
        expect(again).toEqual({ ok: false, error: "email_taken" });
    });

    it("gives people with the same name different profile addresses", async () => {
        const signUp = () => registerUser({ role: "alumni", firstName: "Lorna", lastName: "Ramos-Diño", email: uniqueEmail(), password: GOOD_PASSWORD });
        const first = await signUp(), second = await signUp();
        expect(first.ok && first.user.slug).toBe("lorna-ramos-dino");
        expect(second.ok && second.user.slug).toBe("lorna-ramos-dino-2");
    });

    it("confirms the email once, then moves the person on to sending their details", async () => {
        const user = await register();
        const token = await linkTokenFor(user.email, "verify-email");
        expect((await verifyEmailWithToken(token))?.status).toBe("onboarding");
        expect(await verifyEmailWithToken(token)).toBeUndefined();
        expect(await verifyEmailWithToken("not-a-real-token")).toBeUndefined();
    });

    it("does not accept an expired link", async () => {
        const user = await register();
        const token = await linkTokenFor(user.email, "verify-email");
        await run("UPDATE email_tokens SET expires_at = $1 WHERE token_hash = $2", [minutesAgo(1), sha256(token)]);
        expect(await verifyEmailWithToken(token)).toBeUndefined();
        expect(await statusOf(user.id)).toBe("unverified_email");
    });

    it("limits how often the link can be sent again", async () => {
        const user = await register();
        const again = await sendVerificationEmail(user);
        expect(again.ok).toBe(false);
        expect(await listOutbox(user.email)).toHaveLength(1);
    });
});

describe("sign-in", () => {
    it("accepts the right password and rejects a wrong one or an unknown email the same way", async () => {
        const user = await register();
        expect(await authenticate(user.email, GOOD_PASSWORD, null)).toMatchObject({ ok: true, user: { id: user.id } });
        expect(await authenticate(user.email, "Wrong2026xx", null)).toEqual({ ok: false, reason: "invalid" });
        expect(await authenticate(uniqueEmail("nobody"), GOOD_PASSWORD, null)).toEqual({ ok: false, reason: "invalid" });
    });

    it(`locks the account after ${LOCKOUT_ATTEMPTS} failed attempts, even for the right password`, async () => {
        const user = await register();
        for (let i = 0; i < LOCKOUT_ATTEMPTS - 1; i++) {
            expect(await authenticate(user.email, "Wrong2026xx", null)).toEqual({ ok: false, reason: "invalid" });
        }
        expect(await authenticate(user.email, "Wrong2026xx", null)).toMatchObject({ ok: false, reason: "locked" });
        expect(await authenticate(user.email, GOOD_PASSWORD, null)).toMatchObject({ ok: false, reason: "locked" });
    });

    it("lifts the lock once the failures are older than the window", async () => {
        const user = await register();
        for (let i = 0; i < LOCKOUT_ATTEMPTS; i++) await authenticate(user.email, "Wrong2026xx", null);
        await run("UPDATE login_attempts SET created_at = $1 WHERE email = $2", [minutesAgo(16), user.email]);
        expect(await authenticate(user.email, GOOD_PASSWORD, null)).toMatchObject({ ok: true });
    });

    it("does not count failures from before a successful sign-in", async () => {
        const user = await register();
        for (let i = 0; i < LOCKOUT_ATTEMPTS - 1; i++) await authenticate(user.email, "Wrong2026xx", null);
        await authenticate(user.email, GOOD_PASSWORD, null);
        expect(await authenticate(user.email, "Wrong2026xx", null)).toEqual({ ok: false, reason: "invalid" });
    });

    it("refuses suspended accounts", async () => {
        const user = await register();
        await run("UPDATE users SET status = 'suspended' WHERE id = $1", [user.id]);
        expect(await authenticate(user.email, GOOD_PASSWORD, null)).toEqual({ ok: false, reason: "suspended" });
    });

    it("ignores expired sessions", async () => {
        const user = await register();
        await insertSession("live", user.id, new Date(Date.now() + 60_000).toISOString());
        await insertSession("old", user.id, minutesAgo(1));
        expect((await findSessionUser("live"))?.id).toBe(user.id);
        expect(await findSessionUser("old")).toBeUndefined();
    });
});

describe("passwords", () => {
    it("sends no reset email for an unknown address", async () => {
        const email = uniqueEmail("nobody");
        await requestPasswordReset(email);
        expect(await listOutbox(email)).toHaveLength(0);
    });

    it("resets the password once, signs out everywhere and clears a lock", async () => {
        const user = await register();
        await insertSession(sha256("device-1"), user.id, new Date(Date.now() + 60_000).toISOString());
        for (let i = 0; i < LOCKOUT_ATTEMPTS; i++) await authenticate(user.email, "Wrong2026xx", null);

        await requestPasswordReset(user.email);
        const token = await linkTokenFor(user.email, "reset-password");
        expect(await resetPasswordWithToken(token, "NewBridge2027")).toBe(true);
        expect(await resetPasswordWithToken(token, "Another2028x")).toBe(false);

        expect(await findSessionUser(sha256("device-1"))).toBeUndefined();
        expect(await authenticate(user.email, GOOD_PASSWORD, null)).toEqual({ ok: false, reason: "invalid" });
        expect(await authenticate(user.email, "NewBridge2027", null)).toMatchObject({ ok: true });
        expect((await listOutbox(user.email))[0].subject).toBe("Your Skillbridge password was changed");
    });

    it("changes the password only with the current one, keeping this device signed in", async () => {
        const user = await register();
        const here = sha256("this-device"), there = sha256("other-device");
        await insertSession(here, user.id, new Date(Date.now() + 60_000).toISOString());
        await insertSession(there, user.id, new Date(Date.now() + 60_000).toISOString());

        expect(await changePassword(user.id, "Wrong2026xx", "NewBridge2027", here)).toEqual({ ok: false, reason: "wrong_password" });
        expect(await changePassword(user.id, GOOD_PASSWORD, "NewBridge2027", here)).toEqual({ ok: true });
        expect((await findSessionUser(here))?.id).toBe(user.id);
        expect(await findSessionUser(there)).toBeUndefined();
    });
});

describe("verification by career services", () => {
    it("puts submitted details in the queue and tells the admins", async () => {
        const admin = await makeAdmin();
        const user = await verifiedAndSubmitted();
        expect(user.status).toBe("pending");
        expect(user.submittedAt).not.toBeNull();
        expect((await listOutbox(admin.email))[0].subject).toBe(`Verify a new alumni: Pia Aquino`);
    });

    it("verifies once and emails the person", async () => {
        const admin = await makeAdmin();
        const user = await verifiedAndSubmitted();
        expect(await approveUser(admin.id, user.id)).toBe(true);
        expect(await approveUser(admin.id, user.id)).toBe(false);
        expect(await findUserById(user.id)).toMatchObject({ status: "active", verifiedAt: expect.any(String) });
        expect((await listOutbox(user.email))[0].subject).toBe("Your Skillbridge account is verified");
    });

    it("sends back with a note, and a corrected resubmission clears the note", async () => {
        const admin = await makeAdmin();
        const user = await verifiedAndSubmitted();
        expect(await rejectUser(admin.id, user.id, "Your ID number does not match our records.")).toBe(true);
        expect(await findUserById(user.id)).toMatchObject({ status: "rejected", rejectionReason: "Your ID number does not match our records." });

        await submitAlumniDetails((await findUserById(user.id))!, graduateSignUp({ education: { idNumber: "2020-01127", program: "Computer Technology", gradYear: 2024 } }));
        expect(await findUserById(user.id)).toMatchObject({ status: "pending", rejectionReason: null });
    });

    it("keeps employer details", async () => {
        const user = await register("employer");
        await verifyEmailWithToken(await linkTokenFor(user.email, "verify-email"));
        await submitEmployerDetails((await findUserById(user.id))!, {
            orgName: "Bulacan Precision Works", industry: "Manufacturing", website: "", region: "Bulacan", about: "", contactTitle: "HR Officer",
        });
        expect(await statusOf(user.id)).toBe("pending");
    });

    it("lets admins skip onboarding when they confirm their email", async () => {
        const id = await createAccount({ role: "admin", firstName: "A", lastName: "B", email: uniqueEmail("admin"), password: GOOD_PASSWORD });
        const admin = (await findUserById(id))!;
        await sendVerificationEmail(admin);
        expect((await verifyEmailWithToken(await linkTokenFor(admin.email, "verify-email")))?.status).toBe("active");
    });
});
