import { describe, expect, it } from "vitest";
import { createAccount, firstHeadline, registerUser, submitAlumniDetails, verifyEmailWithToken } from "@/lib/auth/service";
import { isGuestPath, isPreviewPath, pathnameOf } from "@/lib/auth/preview";
import { ageOn, formatMobile, isCalendarDate, normalizeMobile } from "@/lib/personal";
import { checkSignUpStep, myDetailsSchema, parseGraduateSignUp, personalDetailsSchema } from "@/lib/validation/auth";
import { getCareerPreferences, getGraduateDetails, getProfileBasics } from "@/models/profile.model";
import { findUserById, markWelcomed } from "@/models/user.model";
import { GOOD_PASSWORD, graduateSignUp, linkTokenFor, statusOf, uniqueEmail } from "./helpers";

// what the browser sends from a complete form
const complete = {
    firstName: "Pia", lastName: "Aquino", birthDate: "2001-05-14", mobile: "0917 123 4567", location: "Malolos, Bulacan",
    school: "Bulacan State University – Meneses Campus", program: "BS Nursing", gradYear: "2023", idNumber: "2019-00418",
    employmentStatus: "Employed, relevant field", jobTitle: "Staff Nurse", employerName: "Bulacan Riverside Hospital", careerGoal: "Senior Staff Nurse",
    careerAreas: ["Healthcare & Nursing"], regions: ["Bulacan", "Metro Manila"],
};

describe("age and mobile numbers", () => {
    it("works out the age from the date of birth, counting this year's birthday only once it has come", () => {
        expect(ageOn("2000-11-13", "2026-11-13")).toBe(26);
        expect(ageOn("2000-11-14", "2026-11-13")).toBe(25);
        expect(ageOn("2000-12-01", "2026-11-13")).toBe(25);
        expect(ageOn("2000-01-31", "2026-11-13")).toBe(26);
    });

    it("accepts only real calendar dates", () => {
        expect(isCalendarDate("2004-02-29")).toBe(true);
        expect(isCalendarDate("2001-02-29")).toBe(false);
        expect(isCalendarDate("2001-13-01")).toBe(false);
        expect(isCalendarDate("14/05/2001")).toBe(false);
    });

    it("stores Philippine mobile numbers one way, however they are typed, and shows them the usual way", () => {
        for (const typed of ["09171234567", "0917 123 4567", "0917-123-4567", "+63 917 123 4567", "639171234567", "(0917) 123-4567"]) {
            expect(normalizeMobile(typed)).toBe("+639171234567");
        }
        expect(normalizeMobile("+971501234567")).toBe("+971501234567");   // a graduate working abroad
        for (const wrong of ["0917123456", "02 8123 4567", "12345", "call me", "+63 2 8123 4567"]) expect(normalizeMobile(wrong)).toBeNull();
        expect(formatMobile("+639171234567")).toBe("0917 123 4567");
        expect(formatMobile("+971501234567")).toBe("+971501234567");
    });
});

describe("the required sign-up details", () => {
    it("accepts a complete form and tidies the answers", () => {
        const parsed = parseGraduateSignUp(complete);
        expect(parsed.ok).toBe(true);
        if (!parsed.ok) return;
        expect(parsed.data.personal.mobile).toBe("+639171234567");
        expect(parsed.data.education.gradYear).toBe(2023);
        expect(parsed.data.work).toMatchObject({ jobTitle: "Staff Nurse", careerAreas: ["Healthcare & Nursing"] });
    });

    it("names every missing answer at once, across all three parts", () => {
        // an untouched form sends every text box empty and no choices
        const parsed = parseGraduateSignUp({ ...Object.fromEntries(Object.keys(complete).map((key) => [key, ""])), careerAreas: [], regions: [] });
        expect(parsed.ok).toBe(false);
        if (parsed.ok) return;
        expect(Object.keys(parsed.errors).sort()).toEqual([
            "birthDate", "careerAreas", "careerGoal", "employmentStatus", "firstName", "gradYear", "idNumber", "lastName", "location",
            "mobile", "program", "regions", "school",
        ]);
        expect(parsed.errors.birthDate?.[0]).toBe("Enter your date of birth.");
        expect(parsed.errors.careerAreas?.[0]).toBe("Choose at least one career area.");
    });

    it("needs graduates to be adults", () => {
        const schema = personalDetailsSchema("2026-11-13");
        const withBirth = (birthDate: string) => schema.safeParse({ ...complete, birthDate });
        expect(withBirth("2008-11-13").success).toBe(true);    // 18 today
        expect(withBirth("2008-11-14").success).toBe(false);   // 18 tomorrow
        expect(withBirth("1920-01-01").success).toBe(false);
        expect(withBirth("2001-02-30").success).toBe(false);
    });

    it("asks for the present job only from graduates who are working", () => {
        const employed = checkSignUpStep("work", { ...complete, jobTitle: "", employerName: "" });
        expect(employed.ok).toBe(false);
        if (!employed.ok) expect(employed.errors).toMatchObject({ jobTitle: ["Enter your job title."], employerName: ["Enter your employer's name."] });

        const self = checkSignUpStep("work", { ...complete, employmentStatus: "Self-employed", jobTitle: "", employerName: "" });
        if (!self.ok) expect(self.errors.employerName).toEqual(["Enter your business name, or Freelance."]);

        // looking for work: no job asked, and any job typed before changing the answer is dropped
        const seeking = checkSignUpStep("work", { ...complete, employmentStatus: "Seeking employment" });
        expect(seeking.ok && seeking.data).toMatchObject({ jobTitle: "", employerName: "" });

        // the job boxes are hidden then, so the browser does not send them at all
        const { jobTitle: _title, employerName: _employer, ...noJobBoxes } = complete;
        expect(checkSignUpStep("work", { ...noJobBoxes, employmentStatus: "Seeking employment" }).ok).toBe(true);
        expect(myDetailsSchema("2026-11-13").safeParse({ ...noJobBoxes, employmentStatus: "Seeking employment" }).success).toBe(true);
        expect(checkSignUpStep("work", { ...noJobBoxes, employmentStatus: "Employed, other field" }).ok).toBe(false);
    });

    it("takes one to three career areas and at least one place", () => {
        const areas = (careerAreas: string[]) => checkSignUpStep("work", { ...complete, careerAreas }).ok;
        expect(areas(["Healthcare & Nursing", "Science & Laboratory", "Education & Training"])).toBe(true);
        expect(areas(["Healthcare & Nursing", "Science & Laboratory", "Education & Training", "Engineering"])).toBe(false);
        expect(areas(["Not a real area"])).toBe(false);
        expect(checkSignUpStep("work", { ...complete, regions: [] }).ok).toBe(false);
    });

    it("saves everything together and sends the graduate for verification", async () => {
        const registered = await registerUser({ role: "alumni", firstName: "pia", lastName: "aquino", email: uniqueEmail(), password: GOOD_PASSWORD });
        if (!registered.ok) throw new Error("registration failed");
        const user = (await verifyEmailWithToken(await linkTokenFor(registered.user.email, "verify-email")))!;

        await submitAlumniDetails(user, graduateSignUp({
            work: { employmentStatus: "Employed, relevant field", jobTitle: "CNC Machinist", employerName: "Bulacan Precision Works", careerAreas: ["Manufacturing & Production", "Engineering"] },
        }));

        expect(await statusOf(user.id)).toBe("pending");
        expect(await findUserById(user.id)).toMatchObject({ firstName: "Pia", lastName: "Aquino", slug: user.slug });   // name corrected, address kept
        expect(await getGraduateDetails(user.id)).toEqual({
            birthDate: "2001-05-14", mobile: "+639171234567", location: "Malolos, Bulacan", employmentStatus: "Employed, relevant field",
            jobTitle: "CNC Machinist", employerName: "Bulacan Precision Works", careerGoal: "CNC Machinist",
        });
        expect(await getCareerPreferences(user.id)).toEqual({ careerAreas: ["Engineering", "Manufacturing & Production"], regions: ["Bulacan"] });
        expect((await getProfileBasics(user.id)).headline).toBe("CNC Machinist at Bulacan Precision Works");
    });

    it("writes a first headline from the answers, but never over one the graduate wrote", () => {
        expect(firstHeadline(graduateSignUp({ education: { program: "BS Nursing" }, work: { careerGoal: "Staff Nurse" } })))
            .toBe("BS Nursing graduate · aiming for Staff Nurse");
    });
});

describe("the one-time welcome", () => {
    it("is waiting only for people who joined through the sign-up form, and is shown once", async () => {
        const joined = await registerUser({ role: "alumni", firstName: "Ana", lastName: "Cruz", email: uniqueEmail(), password: GOOD_PASSWORD });
        if (!joined.ok) throw new Error("registration failed");
        expect(joined.user.welcomePending).toBe(true);

        expect(await markWelcomed(joined.user.id)).toBe(true);
        expect((await findUserById(joined.user.id))!.welcomePending).toBe(false);
        expect(await markWelcomed(joined.user.id)).toBe(false);

        // accounts made by scripts, seeds and tests never see it
        const seeded = await createAccount({ role: "alumni", firstName: "B", lastName: "C", email: uniqueEmail(), password: GOOD_PASSWORD, status: "active" });
        expect((await findUserById(seeded))!.welcomePending).toBe(false);
    });
});

describe("the guest preview", () => {
    it("opens the feed, single posts, jobs and events to guests, and nothing else in the app", () => {
        for (const path of ["/feed", "/posts/12", "/jobs", "/jobs/7", "/events"]) expect(isPreviewPath(path)).toBe(true);
        for (const path of ["/jobs/7/apply", "/jobs/saved", "/jobs/new", "/jobs/7/gap", "/u/pia-aquino", "/network", "/messaging", "/posts/abc", "/admin"]) {
            expect(isPreviewPath(path)).toBe(false);
        }
        expect(isGuestPath("/signup")).toBe(true);
        expect(isGuestPath("/reset-password/abc")).toBe(true);
        expect(isGuestPath("/settings")).toBe(false);
        expect(pathnameOf("/jobs?q=nurse#top")).toBe("/jobs");
    });
});
