import { describe, expect, it } from "vitest";
import { one, run, scalar, withClient } from "@/lib/db";
import { listOutbox } from "@/lib/mail";
import { decryptField, encryptExistingPersonalData, encryptField, isEncrypted, resetEncryptionKey } from "@/lib/encryption";
import {
    checkSignInCode, countTrustedDevices, findSignInChallenge, forgetTrustedDevices, getTwoFactorPolicy, isTrustedDevice,
    isTwoFactorRequiredForUser, resendSignInCode, setTwoFactorPolicy, startSignInChallenge, trustDevice, updateUserTwoFactor,
} from "@/lib/auth/two-factor";
import { LOCKOUT_ATTEMPTS } from "@/lib/auth/policy";
import { listAudit, recordAudit } from "@/lib/audit";
import { changePassword, requestPasswordReset, resetPasswordWithToken } from "@/lib/auth/service";
import { getAlumniDetails, getGraduateDetails, saveGraduateDetails } from "@/models/profile.model";
import { findUserById } from "@/models/user.model";
import { GOOD_PASSWORD, linkTokenFor, makeAlumni } from "./helpers";

const newestCode = async (email: string) => {
    for (const message of await listOutbox(email)) {
        const match = message.bodyText.match(/sign-in code: (\d{6})/);
        if (match) return match[1];
    }
    throw new Error(`No sign-in code sent to ${email}`);
}

const otherThan = (code: string) => (code === "000000" ? "111111" : "000000");

const rawProfile = async (userId: number) =>
    (await one<{ birth_date: string, mobile: string, id_number: string, location: string }>(
        "SELECT birth_date, mobile, id_number, location FROM profiles WHERE user_id = $1",
        [userId],
    ))!;

describe("encrypted personal details", () => {
    it("stores the date of birth, mobile number and student ID encrypted, and reads them back as typed", async () => {
        const id = await makeAlumni();
        await saveGraduateDetails(id, {
            birthDate: "2001-05-14", mobile: "+639171234567", location: "Malolos, Bulacan", employmentStatus: "Seeking employment",
            jobTitle: "", employerName: "", careerGoal: "CNC Machinist",
        });

        const raw = await rawProfile(id);
        expect(isEncrypted(raw.birth_date) && isEncrypted(raw.mobile) && isEncrypted(raw.id_number)).toBe(true);
        expect(`${raw.birth_date}${raw.mobile}${raw.id_number}`).not.toMatch(/2001-05-14|9171234567|2019-00001/);
        expect(raw.location).toBe("Malolos, Bulacan");   // shown on the profile, so kept readable

        expect(await getGraduateDetails(id)).toMatchObject({ birthDate: "2001-05-14", mobile: "+639171234567" });
        expect((await getAlumniDetails(id))?.idNumber).toBe("2019-00001");
    });

    it("gives a different result each time, leaves empty values empty and never encrypts twice", () => {
        const a = encryptField("+639171234567");
        const b = encryptField("+639171234567");
        expect(a).not.toBe(b);
        expect(decryptField(a)).toBe("+639171234567");
        expect(decryptField(b)).toBe("+639171234567");
        expect(encryptField(a)).toBe(a);
        expect(encryptField("")).toBe("");
        expect(encryptField(null)).toBeNull();
    });

    it("refuses to decrypt with another key or after the stored value was changed", () => {
        const stored = encryptField("2019-00418");
        // "enc", "v1", iv, auth tag, ciphertext: change the ciphertext's first character
        const parts = stored.split(":");
        parts[4] = (parts[4][0] === "A" ? "B" : "A") + parts[4].slice(1);
        expect(() => decryptField(parts.join(":"))).toThrow(/encryption key/);

        const testKey = process.env.DATA_ENCRYPTION_KEY;
        try {
            process.env.DATA_ENCRYPTION_KEY = "ab".repeat(32);
            resetEncryptionKey();
            expect(() => decryptField(stored)).toThrow(/encryption key/);
        } finally {
            process.env.DATA_ENCRYPTION_KEY = testKey;
            resetEncryptionKey();
        }
        expect(decryptField(stored)).toBe("2019-00418");
    });

    it("encrypts details that were saved before encryption was added", async () => {
        const id = await makeAlumni();
        await run("UPDATE profiles SET birth_date = '2000-01-02', mobile = '+639181234567', id_number = 'PLAIN-0001' WHERE user_id = $1", [id]);

        expect(await withClient((client) => encryptExistingPersonalData(client))).toBeGreaterThanOrEqual(1);
        const raw = await rawProfile(id);
        expect(isEncrypted(raw.birth_date) && isEncrypted(raw.mobile) && isEncrypted(raw.id_number)).toBe(true);
        expect((await getAlumniDetails(id))?.idNumber).toBe("PLAIN-0001");
        expect((await getGraduateDetails(id))?.birthDate).toBe("2000-01-02");
        expect(await withClient((client) => encryptExistingPersonalData(client))).toBe(0);
    });
});

describe("two-step sign-in", () => {
    // Regression: parallel requests must not reuse a code or lose failed attempts.
    it("consumes a code only once under concurrent requests", async () => {
        const user = (await findUserById(await makeAlumni()))!;
        const token = await startSignInChallenge(user, "/feed");
        const code = await newestCode(user.email);
        const results = await Promise.all(Array.from({ length: 3 }, () => checkSignInCode(token, code)));
        expect(results.filter((result) => result.ok)).toHaveLength(1);
    });

    it("counts concurrent incorrect codes toward the five-attempt limit", async () => {
        const user = (await findUserById(await makeAlumni()))!;
        const token = await startSignInChallenge(user, "/feed");
        const code = await newestCode(user.email);
        await Promise.all(Array.from({ length: 5 }, () => checkSignInCode(token, otherThan(code))));
        expect(await checkSignInCode(token, code)).toEqual({ ok: false, reason: "expired" });
    });

    it("invalidates pending sign-in codes when the password changes", async () => {
        const user = (await findUserById(await makeAlumni()))!;
        const token = await startSignInChallenge(user, "/feed");
        const code = await newestCode(user.email);
        expect(await changePassword(user.id, GOOD_PASSWORD, "ChangedBridge2027")).toEqual({ ok: true });
        expect(await checkSignInCode(token, code)).toEqual({ ok: false, reason: "expired" });
    });
    it("emails a 6-digit code that finishes the sign-in once, and stores only its hash", async () => {
        const user = (await findUserById(await makeAlumni()))!;
        const token = await startSignInChallenge(user, "/jobs");
        const code = await newestCode(user.email);

        expect(code).toMatch(/^\d{6}$/);
        expect(await scalar<string>("SELECT code_hash FROM sign_in_challenges WHERE user_id = $1", [user.id])).not.toContain(code);
        expect(await findSignInChallenge(token)).toMatchObject({ userId: user.id, nextPath: "/jobs", attemptsLeft: 5 });
        expect(await checkSignInCode(token, code)).toEqual({ ok: true, userId: user.id, nextPath: "/jobs" });
        expect(await checkSignInCode(token, code)).toEqual({ ok: false, reason: "expired" });
        expect(await checkSignInCode(undefined, code)).toEqual({ ok: false, reason: "expired" });
    });

    it("counts wrong codes and drops the sign-in after the fifth", async () => {
        const user = (await findUserById(await makeAlumni()))!;
        const token = await startSignInChallenge(user, "/feed");
        const code = await newestCode(user.email);

        for (let left = 4; left >= 1; left--) {
            expect(await checkSignInCode(token, otherThan(code))).toEqual({ ok: false, reason: "wrong", userId: user.id, attemptsLeft: left });
        }
        expect(await checkSignInCode(token, otherThan(code))).toEqual({ ok: false, reason: "blocked", userId: user.id });
        expect(await checkSignInCode(token, code)).toEqual({ ok: false, reason: "expired" });
    });

    it("does not accept a code after 10 minutes, or a code from an earlier sign-in", async () => {
        const user = (await findUserById(await makeAlumni()))!;
        const first = await startSignInChallenge(user, "/feed");
        const firstCode = await newestCode(user.email);
        const second = await startSignInChallenge(user, "/feed");
        expect(await checkSignInCode(first, firstCode)).toEqual({ ok: false, reason: "expired" });

        await run("UPDATE sign_in_challenges SET expires_at = $1 WHERE user_id = $2", [new Date(Date.now() - 1000).toISOString(), user.id]);
        expect(await findSignInChallenge(second)).toBeUndefined();
        expect(await checkSignInCode(second, await newestCode(user.email))).toEqual({ ok: false, reason: "expired" });
    });

    it("sends a new code at most once a minute, and the earlier code stops working", async () => {
        const user = (await findUserById(await makeAlumni()))!;
        const token = await startSignInChallenge(user, "/feed");
        const firstCode = await newestCode(user.email);

        expect(await resendSignInCode(token)).toMatchObject({ ok: false, reason: "wait" });
        await run("UPDATE sign_in_challenges SET sent_at = $1 WHERE user_id = $2", [new Date(Date.now() - 120_000).toISOString(), user.id]);
        expect(await resendSignInCode(token)).toEqual({ ok: true, userId: user.id });

        const secondCode = await newestCode(user.email);
        if (secondCode !== firstCode) expect(await checkSignInCode(token, firstCode)).toMatchObject({ ok: false, reason: "wrong" });
        expect(await checkSignInCode(token, secondCode)).toMatchObject({ ok: true });
    });

    it("trusts a device for one person for 90 days, until the devices are forgotten", async () => {
        const a = await makeAlumni();
        const b = await makeAlumni();
        const { token, expiresAt } = await trustDevice(a, "Test browser");

        expect(await isTrustedDevice(a, token)).toBe(true);
        expect(await isTrustedDevice(b, token)).toBe(false);
        expect(await isTrustedDevice(a, undefined)).toBe(false);
        expect(expiresAt.getTime() - Date.now()).toBeGreaterThan(89 * 86_400_000);
        expect(await countTrustedDevices(a)).toBe(1);

        await forgetTrustedDevices(a);
        expect(await isTrustedDevice(a, token)).toBe(false);
        expect(await countTrustedDevices(a)).toBe(0);
    });

    it("a password change keeps only the current device trusted; a reset forgets every device and open sign-in", async () => {
        const user = (await findUserById(await makeAlumni()))!;
        const here = (await trustDevice(user.id)).token;
        const elsewhere = (await trustDevice(user.id)).token;

        expect(await changePassword(user.id, GOOD_PASSWORD, "NewBridge2027", undefined, here)).toEqual({ ok: true });
        expect(await isTrustedDevice(user.id, here)).toBe(true);
        expect(await isTrustedDevice(user.id, elsewhere)).toBe(false);

        const waiting = await startSignInChallenge(user, "/feed");
        await requestPasswordReset(user.email);
        expect(await resetPasswordWithToken(await linkTokenFor(user.email, "reset-password"), "Another2028x")).toBe(true);
        expect(await isTrustedDevice(user.id, here)).toBe(false);
        expect(await findSignInChallenge(waiting)).toBeUndefined();
        expect((await listAudit({ q: user.email })).entries.map((entry) => entry.action)).toContain("password_reset");
    });

    it("enforces admin 2FA policy (required / optional / off) and password-checked member toggles", async () => {
        const userId = await makeAlumni();
        try {
            // Default policy is required and users start with 2FA enabled
            expect(await getTwoFactorPolicy()).toBe("required");
            expect((await findUserById(userId))!.twoFactorEnabled).toBe(true);
            expect(isTwoFactorRequiredForUser({ twoFactorEnabled: false }, "required")).toBe(true);
            expect(isTwoFactorRequiredForUser({ twoFactorEnabled: true }, "off")).toBe(false);
            expect(isTwoFactorRequiredForUser({ twoFactorEnabled: true }, "optional")).toBe(true);
            expect(isTwoFactorRequiredForUser({ twoFactorEnabled: false }, "optional")).toBe(false);

            // Blocked when admin policy is required or off
            expect(await updateUserTwoFactor(userId, false, GOOD_PASSWORD)).toEqual({ ok: false, reason: "policy_required" });
            await setTwoFactorPolicy("off");
            expect(await getTwoFactorPolicy()).toBe("off");
            expect(await updateUserTwoFactor(userId, true)).toEqual({ ok: false, reason: "policy_off" });

            // Optional allows member toggle: disabling requires current password and cancels pending challenges
            await setTwoFactorPolicy("optional");
            expect(await updateUserTwoFactor(userId, false, "")).toEqual({ ok: false, reason: "missing_password" });
            expect(await updateUserTwoFactor(userId, false, "WrongPass123!")).toEqual({ ok: false, reason: "wrong_password" });

            const user = (await findUserById(userId))!;
            const pending = await startSignInChallenge(user, "/feed");
            expect(await updateUserTwoFactor(userId, false, GOOD_PASSWORD)).toEqual({ ok: true, enabled: false });
            expect((await findUserById(userId))!.twoFactorEnabled).toBe(false);
            expect(await findSignInChallenge(pending)).toBeUndefined();

            // Re-enabling does not require password
            expect(await updateUserTwoFactor(userId, true)).toEqual({ ok: true, enabled: true });
            expect((await findUserById(userId))!.twoFactorEnabled).toBe(true);

            // Repeated wrong passwords trigger lockout on disabling 2FA
            const lockedUserId = await makeAlumni();
            for (let i = 0; i < LOCKOUT_ATTEMPTS; i++) {
                expect(await updateUserTwoFactor(lockedUserId, false, `BadPass${i}!!`)).toEqual({ ok: false, reason: "wrong_password" });
            }
            const locked = await updateUserTwoFactor(lockedUserId, false, GOOD_PASSWORD);
            expect(locked.ok).toBe(false);
            if (!locked.ok) expect(locked.reason).toBe("locked");
            expect((await findUserById(lockedUserId))!.twoFactorEnabled).toBe(true);
        } finally {
            await setTwoFactorPolicy("required");
        }
    });
});

describe("audit log", () => {
    it("lists entries newest first, by kind and by search", async () => {
        const person = (await findUserById(await makeAlumni({ firstName: "Audra", lastName: "Quillfeather" })))!;
        await recordAudit({ action: "sign_in", actor: person, details: "Code confirmed", ip: "10.0.0.5" });
        await recordAudit({ action: "account_suspended", actor: person, target: { type: "user", id: person.id, label: "Someone Else (someone@test.example)" } });

        const newest = (await listAudit({})).entries[0];
        expect(newest).toMatchObject({ action: "account_suspended", label: "Account suspended", group: "accounts", actorName: "Audra Quillfeather" });
        expect((await listAudit({ group: "security" })).entries.every((entry) => entry.group === "security")).toBe(true);
        expect((await listAudit({ q: "10.0.0.5" })).entries.map((entry) => entry.action)).toEqual(["sign_in"]);
        expect((await listAudit({ q: "Quillfeather" })).total).toBe(2);
        expect((await listAudit({ q: "someone@test" })).total).toBe(1);
    });

    it("matches % and _ in a search as plain characters", async () => {
        await recordAudit({ action: "match_weights_changed", actorEmail: "weights@test.example", details: "Skills 100% of the score" });
        await recordAudit({ action: "skill_added", actorEmail: "skill@test.example", details: "No percent sign here" });
        expect((await listAudit({ q: "100%" })).entries.every((entry) => entry.details?.includes("100%"))).toBe(true);
        expect((await listAudit({ q: "%" })).entries.every((entry) => entry.details?.includes("%"))).toBe(true);
    });

    it("pages through entries, 50 at a time", async () => {
        for (let i = 0; i < 55; i++) await recordAudit({ action: "sign_out", actorEmail: `pager${i}@test.example` });
        const first = await listAudit({ q: "pager" });
        expect(first).toMatchObject({ total: 55, page: 1, pageCount: 2 });
        expect(first.entries).toHaveLength(50);
        expect((await listAudit({ q: "pager", page: 2 })).entries).toHaveLength(5);
        expect((await listAudit({ q: "pager", page: 99 })).page).toBe(2);
    });

    it("cannot be changed or deleted, not even directly in the database", async () => {
        await recordAudit({ action: "sign_out", actorEmail: "locked@test.example" });
        await expect(run("UPDATE audit_log SET action = 'sign_in'")).rejects.toThrow(/cannot be changed/);
        await expect(run("DELETE FROM audit_log")).rejects.toThrow(/cannot be deleted/);
    });
});
