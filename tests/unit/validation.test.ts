import { describe, expect, it } from "vitest";
import { safeNextPath } from "@/lib/forms";
import { alumniDetailsSchema, employerDetailsSchema, passwordSchema, signupSchema } from "@/lib/validation/auth";

describe("password rules", () => {
    // Regression: bcrypt truncates UTF-8 bytes, not JavaScript characters.
    it("rejects passwords exceeding bcrypt's 72-byte limit", () => {
        expect(passwordSchema.safeParse("A1" + "é".repeat(36)).success).toBe(false);
        expect(passwordSchema.safeParse("A1" + "é".repeat(35)).success).toBe(true);
    });
    it.each([
        ["short1", "Use at least 10 characters."],
        ["onlyletterslong", "Include at least one number."],
        ["1234567890", "Include at least one letter."],
    ])("rejects %s", (password, message) => {
        const result = passwordSchema.safeParse(password);
        expect(result.success).toBe(false);
        expect(result.error?.issues.map((issue) => issue.message)).toContain(message);
    });

    it("accepts 10+ characters with a letter and a number", () => {
        expect(passwordSchema.safeParse("Bridge2026x").success).toBe(true);
    });
});

describe("sign-up form", () => {
    const valid = { role: "alumni", firstName: " Pia ", lastName: "Aquino", email: " Pia@Example.ORG ", password: "Bridge2026x", consent: "on" };

    it("tidies the email and names", () => {
        expect(signupSchema.parse(valid)).toMatchObject({ firstName: "Pia", email: "pia@example.org" });
    });

    it("only allows alumni and employers to sign up (no admins, no students)", () => {
        expect(signupSchema.safeParse({ ...valid, role: "employer" }).success).toBe(true);
        expect(signupSchema.safeParse({ ...valid, role: "admin" }).success).toBe(false);
        expect(signupSchema.safeParse({ ...valid, role: "student" }).success).toBe(false);
    });

    it("needs consent", () => {
        expect(signupSchema.safeParse({ ...valid, consent: undefined }).success).toBe(false);
    });
});

describe("verification details", () => {
    it("needs a graduation year that has already happened", () => {
        const details = (gradYear: string) => ({ idNumber: "2019-00418", school: "Bulacan State University – Meneses Campus", program: "BS Nursing", gradYear });
        expect(alumniDetailsSchema(2026).safeParse(details("2023")).success).toBe(true);
        expect(alumniDetailsSchema(2026).safeParse(details("2026")).success).toBe(true);
        expect(alumniDetailsSchema(2026).safeParse(details("2027")).success).toBe(false);
        expect(alumniDetailsSchema(2026).safeParse(details("1969")).success).toBe(false);
    });

    it("accepts any school and degree program, but needs both", () => {
        const details = { idNumber: "2021-00256", school: "Polytechnic University of the Philippines", program: "BS Accountancy", gradYear: "2025" };
        expect(alumniDetailsSchema(2026).safeParse(details).success).toBe(true);
        expect(alumniDetailsSchema(2026).safeParse({ ...details, program: "My own diploma course" }).success).toBe(true);
        expect(alumniDetailsSchema(2026).safeParse({ ...details, school: "" }).success).toBe(false);
        expect(alumniDetailsSchema(2026).safeParse({ ...details, program: " " }).success).toBe(false);
    });

    it("accepts an empty website but not a malformed one", () => {
        const base = { orgName: "Northgate", industry: "Electrical", region: "Pampanga", about: "", contactTitle: "Manager" };
        expect(employerDetailsSchema.safeParse({ ...base, website: "" }).success).toBe(true);
        expect(employerDetailsSchema.safeParse({ ...base, website: "https://northgate.example" }).success).toBe(true);
        expect(employerDetailsSchema.safeParse({ ...base, website: "northgate" }).success).toBe(false);
    });
});

describe("returning after sign-in", () => {
    it.each([
        ["/jobs?q=welding", "/jobs?q=welding"],
        ["https://evil.example", "/feed"],
        ["//evil.example", "/feed"],
        ["/\\evil.example", "/feed"],
        [undefined, "/feed"],
    ])("%s -> %s", (next, expected) => {
        expect(safeNextPath(next)).toBe(expected);
    });
});
