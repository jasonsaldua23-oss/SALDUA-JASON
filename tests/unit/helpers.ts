import { scalar } from "@/lib/db";
import { listOutbox } from "@/lib/mail";
import type { GraduateSignUp } from "@/lib/validation/auth";

let counter = 0;
export const uniqueEmail = (prefix = "person") => `${prefix}.${Date.now()}.${++counter}@test.example`;

export const GOOD_PASSWORD = "Bridge2026x";

// the token from the newest link of this kind in the person's inbox
export const linkTokenFor = async (email: string, path: "verify-email" | "reset-password") => {
    for (const message of await listOutbox(email)) {
        const match = message.bodyText.match(new RegExp(`/${path}/([A-Za-z0-9_-]+)`));
        if (match) return match[1];
    }
    throw new Error(`No ${path} link sent to ${email}`);
}

// a verified alumnus with BIT details, straight in the database
export const makeAlumni = async (details: { firstName?: string, lastName?: string, program?: string, gradYear?: number, status?: "active" | "pending" | "suspended" } = {}) => {
    const { createAccount } = await import("@/lib/auth/service");
    const { saveAlumniDetails } = await import("@/models/profile.model");
    const id = await createAccount({
        role: "alumni", firstName: details.firstName ?? "Test", lastName: details.lastName ?? "Alumnus", email: uniqueEmail(),
        password: GOOD_PASSWORD, status: details.status ?? "active", emailVerified: true,
    });
    await saveAlumniDetails(id, { idNumber: "2019-00001", school: "Bulacan State University – Meneses Campus", program: details.program ?? "Machine Technology", gradYear: details.gradYear ?? 2023 });
    return id;
}

export const statusOf = async (userId: number) =>
    (await scalar<string>("SELECT status FROM users WHERE id = $1", [userId]))!;

// everything a graduate gives on the sign-up details form, already checked; change any part with overrides
export const graduateSignUp = (overrides: {
    personal?: Partial<GraduateSignUp["personal"]>, education?: Partial<GraduateSignUp["education"]>, work?: Partial<GraduateSignUp["work"]>,
} = {}): GraduateSignUp => ({
    personal: { firstName: "Pia", lastName: "Aquino", birthDate: "2001-05-14", mobile: "+639171234567", location: "Malolos, Bulacan", ...overrides.personal },
    education: { idNumber: "2019-00418", school: "Bulacan State University – Meneses Campus", program: "Machine Technology", gradYear: 2023, ...overrides.education },
    work: {
        employmentStatus: "Seeking employment", jobTitle: "", employerName: "", careerGoal: "CNC Machinist",
        careerAreas: ["Manufacturing & Production"], regions: ["Bulacan"], ...overrides.work,
    },
});
