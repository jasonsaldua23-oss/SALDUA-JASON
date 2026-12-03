import { describe, expect, it } from "vitest";
import { run } from "@/lib/db";
import { createAccount, submitEmployerDetails } from "@/lib/auth/service";
import { inviteEmployer, joinFromInvite, resendInvite, verifyIfInvited } from "@/lib/auth/invites";
import { listOutbox } from "@/lib/mail";
import { findUsableInvite, getInvite, inviteAcceptedBy, revokeInvite } from "@/models/invite.model";
import { findUserById, findUserRowById } from "@/models/user.model";
import { GOOD_PASSWORD, makeAlumni, uniqueEmail } from "./helpers";

const careerServices = async () => (await findUserById(await createAccount({
    role: "admin", firstName: "Career", lastName: "Services", email: uniqueEmail("admin"), password: GOOD_PASSWORD, status: "active", emailVerified: true,
})))!;

// the token in the newest invitation emailed to this address
const inviteToken = async (email: string) => {
    for (const message of await listOutbox(email)) {
        const match = message.bodyText.match(/\/join\/([A-Za-z0-9_-]+)/);
        if (match) return match[1];
    }
    throw new Error(`No invitation sent to ${email}`);
};

const ORG = { orgName: "Northlink Manufacturing", industry: "Manufacturing", website: "", region: "Bulacan" as const, about: "", contactTitle: "HR Officer" };

describe("employer invitations", () => {
    it("are refused for an email that has an account or an open invitation", async () => {
        const admin = await careerServices();
        const taken = (await findUserById(await makeAlumni()))!;
        expect(await inviteEmployer(admin, { email: taken.email, orgName: "Org", message: "" })).toEqual({ ok: false, error: "has_account" });
        const email = uniqueEmail("hr");
        expect((await inviteEmployer(admin, { email, orgName: "Org", message: "Welcome!" })).ok).toBe(true);
        expect(await inviteEmployer(admin, { email: email.toUpperCase(), orgName: "Org", message: "" })).toEqual({ ok: false, error: "already_invited" });
        expect((await listOutbox(email))[0].bodyText).toContain('Their note: "Welcome!"');
    });

    it("let the invited employer join without confirming the email, then verify them when their details arrive", async () => {
        const admin = await careerServices();
        const email = uniqueEmail("hr");
        const sent = await inviteEmployer(admin, { email, orgName: ORG.orgName, message: "" });
        if (!sent.ok) throw new Error("not sent");
        const token = await inviteToken(email);

        const joined = await joinFromInvite(token, { firstName: "Grace", lastName: "Tan", password: GOOD_PASSWORD });
        if (!joined.ok) throw new Error(joined.error);
        expect(joined.user).toMatchObject({ role: "employer", status: "onboarding", email });
        expect(joined.user.emailVerifiedAt).not.toBeNull();
        expect(await getInvite(sent.id)).toMatchObject({ state: "accepted", acceptedUserId: joined.user.id });
        // the link works once
        expect(await joinFromInvite(token, { firstName: "Someone", lastName: "Else", password: GOOD_PASSWORD })).toEqual({ ok: false, error: "invalid" });

        await submitEmployerDetails(joined.user, ORG, { notifyAdmins: false });
        expect(await verifyIfInvited((await findUserById(joined.user.id))!, null)).toBe(true);
        expect(await findUserRowById(joined.user.id)).toMatchObject({ status: "active", verified_by: admin.id });
        expect((await inviteAcceptedBy(joined.user.id))?.orgName).toBe(ORG.orgName);
    });

    it("never verify an employer who joined on their own", async () => {
        const employer = (await findUserById(await createAccount({
            role: "employer", firstName: "Own", lastName: "Way", email: uniqueEmail("own"), password: GOOD_PASSWORD, status: "onboarding", emailVerified: true,
        })))!;
        await submitEmployerDetails(employer, ORG, { notifyAdmins: false });
        expect(await verifyIfInvited((await findUserById(employer.id))!, null)).toBe(false);
        expect((await findUserById(employer.id))!.status).toBe("pending");
    });

    it("stop working when sent again (new link), withdrawn or expired", async () => {
        const admin = await careerServices();
        const email = uniqueEmail("hr");
        const sent = await inviteEmployer(admin, { email, orgName: "Org", message: "" });
        if (!sent.ok) throw new Error("not sent");
        const first = await inviteToken(email);
        expect(await findUsableInvite(first)).toBeDefined();

        await resendInvite(sent.id, admin);
        const second = await inviteToken(email);
        expect(second).not.toBe(first);
        expect(await findUsableInvite(first)).toBeUndefined();
        expect(await findUsableInvite(second)).toBeDefined();

        await run("UPDATE employer_invites SET expires_at = '2000-01-01T00:00:00.000Z' WHERE id = $1", [sent.id]);
        expect(await findUsableInvite(second)).toBeUndefined();
        expect((await getInvite(sent.id))!.state).toBe("expired");

        await resendInvite(sent.id, admin);   // an expired invitation can be sent again
        expect(await findUsableInvite(await inviteToken(email))).toBeDefined();
        expect(await revokeInvite(sent.id)).toBe(true);
        expect(await findUsableInvite(await inviteToken(email))).toBeUndefined();
        expect(await resendInvite(sent.id, admin)).toBeUndefined();
    });
});
