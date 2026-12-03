import { describe, expect, it } from "vitest";
import { createStaffAccount, isWaitingForPassword, resetPasswordWithToken, sendStaffPasswordLink, authenticate } from "@/lib/auth/service";
import { homePathFor } from "@/lib/auth/home";
import { isCommunityRole } from "@/lib/constants";
import { canMessage } from "@/lib/messaging-rules";
import { staffAccountSchema } from "@/lib/validation/auth";
import { searchPeople } from "@/models/search.model";
import { findUserById } from "@/models/user.model";
import { GOOD_PASSWORD, linkTokenFor, makeAlumni, uniqueEmail } from "./helpers";

describe("staff accounts (faculty and research reviewers)", () => {
    it("are created active with an emailed link to choose a password, which also confirms the email", async () => {
        const email = uniqueEmail("faculty");
        const created = await createStaffAccount({ role: "faculty", firstName: "Liza", lastName: "Ramos", email });
        expect(created.ok).toBe(true);
        if (!created.ok) return;
        const user = (await findUserById(created.userId))!;
        expect(user).toMatchObject({ role: "faculty", status: "active", emailVerifiedAt: null });
        expect(isWaitingForPassword(user)).toBe(true);

        // nobody knows the starting password
        expect((await authenticate(email, GOOD_PASSWORD, null)).ok).toBe(false);
        expect(await resetPasswordWithToken(await linkTokenFor(email, "reset-password"), GOOD_PASSWORD)).toBe(true);
        expect((await authenticate(email, GOOD_PASSWORD, null)).ok).toBe(true);
        const after = (await findUserById(created.userId))!;
        expect(after.emailVerifiedAt).not.toBeNull();
        expect(isWaitingForPassword(after)).toBe(false);
    });

    it("refuse an email that already has an account, and resend the link only once a minute", async () => {
        const email = uniqueEmail("reviewer");
        const first = await createStaffAccount({ role: "reviewer", firstName: "Rey", lastName: "Santos", email });
        expect(await createStaffAccount({ role: "faculty", firstName: "Rey", lastName: "Santos", email: email.toUpperCase() }))
            .toEqual({ ok: false, error: "email_taken" });
        if (!first.ok) throw new Error("not created");
        expect(await sendStaffPasswordLink((await findUserById(first.userId))!)).toMatchObject({ ok: false });
    });

    it("start on their own pages and stay out of the community", async () => {
        expect(homePathFor({ role: "faculty", status: "active" })).toBe("/outcomes");
        expect(homePathFor({ role: "reviewer", status: "active" })).toBe("/review");
        expect(isCommunityRole("faculty")).toBe(false);
        expect(isCommunityRole("admin")).toBe(true);

        const tag = `Zq${Date.now().toString(36)}`;
        const created = await createStaffAccount({ role: "reviewer", firstName: tag, lastName: "Reviewer", email: uniqueEmail("r") });
        if (!created.ok) throw new Error("not created");
        expect(await searchPeople(tag)).toEqual([]);

        const reviewer = (await findUserById(created.userId))!;
        const graduate = (await findUserById(await makeAlumni({ firstName: tag })))!;
        expect((await searchPeople(tag)).map((p) => p.id)).toEqual([graduate.id]);
        expect(await canMessage(reviewer, graduate)).toBe(false);
        expect(await canMessage(graduate, reviewer)).toBe(false);
    });

    it("validates the staff form: only faculty or reviewer, with a real email", () => {
        expect(staffAccountSchema.safeParse({ role: "admin", firstName: "A", lastName: "B", email: "a@b.example" }).success).toBe(false);
        expect(staffAccountSchema.safeParse({ role: "faculty", firstName: "A", lastName: "B", email: "not-an-email" }).success).toBe(false);
        expect(staffAccountSchema.parse({ role: "reviewer", firstName: " Ana ", lastName: "Cruz", email: " Ana@School.EDU " }))
            .toEqual({ role: "reviewer", firstName: "Ana", lastName: "Cruz", email: "ana@school.edu" });
    });
});
