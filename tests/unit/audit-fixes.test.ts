import { beforeAll, describe, expect, it } from "vitest";
import { LOCKOUT_ATTEMPTS } from "@/lib/auth/policy";
import { changePassword } from "@/lib/auth/service";
import { seedCatalogue } from "@/lib/catalogue";
import { deleteAccount } from "@/lib/my-data";
import { employmentReport } from "@/lib/outcomes";
import { manilaToday } from "@/lib/personal";
import { summaryCsv, type TracerAnswers } from "@/lib/tracer";
import { announcementSchema } from "@/lib/validation/campus";
import { jobSchema } from "@/lib/validation/jobs";
import { saveResource } from "@/models/plan.model";
import { listCatalogueSkills } from "@/models/skill.model";
import { findUserById } from "@/models/user.model";
import { GOOD_PASSWORD, makeAlumni } from "./helpers";

beforeAll(async () => { await seedCatalogue(); });

describe("audit regression checks", () => {
    it("omits conditional tracer questions asked to fewer than MIN_GROUP respondents from CSV export", () => {
        const employed: TracerAnswers = {
            sex: "Female",
            employed: "Yes",
            related: "Yes",
        };
        const unemployed: TracerAnswers = {
            sex: "Male",
            employed: "No",
            unemployed_reason: "Health-related",
        };
        const csv = summaryCsv([{
            gradYear: 2025,
            program: "BS Nursing",
            responses: [employed, employed, employed, employed, employed, unemployed],
        }]);

        // Group size is 6 (>= 5), so overall questions and employed-only questions (asked=5) appear
        expect(csv).toContain("Are you presently employed?");
        expect(csv).toContain("Is your present job related to your degree?");
        // Only 1 respondent answered unemployed_reason (< 5), so it must be suppressed
        expect(csv).not.toContain("Main reason you are not employed");
        expect(csv).not.toContain("Health-related");
    });

    it("handles invalid targets, duplicate titles, and missing ids in saveResource without throwing", async () => {
        const skill = (await listCatalogueSkills())[0];
        const base = {
            provider: "TESDA", format: "Online", cost: "Free", url: "https://example.org/course", hours: 8, reviewed: true,
        };

        expect(await saveResource({ ...base, kind: "skill", skillId: 999_999, credentialId: null, title: "Bad skill target" }))
            .toEqual({ ok: false, reason: "invalid_target" });
        expect(await saveResource({ ...base, kind: "credential", skillId: null, credentialId: 999_999, title: "Bad credential target" }))
            .toEqual({ ok: false, reason: "invalid_target" });

        const uniqueTitle = `Audit Unique Course ${Date.now()}`;
        const created = await saveResource({ ...base, kind: "skill", skillId: skill.id, credentialId: null, title: uniqueTitle });
        expect(created).toMatchObject({ ok: true });

        expect(await saveResource({ ...base, kind: "skill", skillId: skill.id, credentialId: null, title: uniqueTitle }))
            .toEqual({ ok: false, reason: "duplicate" });
        expect(await saveResource({ ...base, kind: "experience", skillId: null, credentialId: null, title: `${uniqueTitle} edit` }, 999_999))
            .toEqual({ ok: false, reason: "not_found" });
    });

    it("enforces password lockout on changePassword after repeated wrong attempts", async () => {
        const id = await makeAlumni();
        for (let i = 0; i < LOCKOUT_ATTEMPTS; i++) {
            expect(await changePassword(id, `WrongPass${i}!!`, "NewBridge2027")).toEqual({ ok: false, reason: "wrong_password" });
        }
        const locked = await changePassword(id, GOOD_PASSWORD, "NewBridge2027");
        expect(locked.ok).toBe(false);
        if (!locked.ok) expect(locked.reason).toBe("locked");
    });

    it("enforces password lockout on deleteAccount after repeated wrong attempts", async () => {
        const id = await makeAlumni();
        const user = (await findUserById(id))!;
        for (let i = 0; i < LOCKOUT_ATTEMPTS; i++) {
            expect(await deleteAccount(user, `WrongPass${i}!!`, null)).toBe("wrong_password");
        }
        expect(await deleteAccount(user, GOOD_PASSWORD, null)).toBe("locked");
        expect(await findUserById(id)).toBeDefined();
    });

    it("rejects impossible calendar dates in jobSchema and announcementSchema", async () => {
        const skill = (await listCatalogueSkills())[0];
        const validJob = {
            title: "Staff Nurse",
            orgName: "Bulacan Hospital",
            description: "Provide bedside care and patient monitoring across hospital wards.",
            careerArea: "Healthcare & Nursing",
            region: "Bulacan",
            location: "Malolos",
            workMode: "onsite",
            jobType: "full_time",
            minYears: 0,
            salary: "",
            closesOn: "2099-02-31",
            skills: [{ skillId: skill.id, level: 2, essential: true }],
            credentials: [],
        };
        expect(jobSchema.safeParse(validJob).success).toBe(false);
        expect(jobSchema.safeParse({ ...validJob, closesOn: manilaToday() }).success).toBe(true);

        const validAnnouncement = {
            title: "Campus Job Fair",
            body: "Join career services at the main auditorium this Friday.",
            audience: "all",
            linkUrl: "",
            showUntil: "2099-04-31",
        };
        expect(announcementSchema.safeParse(validAnnouncement).success).toBe(false);
        expect(announcementSchema.safeParse({ ...validAnnouncement, showUntil: manilaToday() }).success).toBe(true);
    });

    it("sorts 'Year not given' after numeric graduation years in employmentReport", () => {
        const report = employmentReport([
            { id: 1, program: "BS Nursing", gradYear: null, employmentStatus: "Seeking employment" },
            { id: 2, program: "BS Nursing", gradYear: 2024, employmentStatus: "Employed, relevant field" },
            { id: 3, program: "BS Nursing", gradYear: 2025, employmentStatus: "Employed, relevant field" },
        ]);
        expect(report.byBatch.map((b) => b.label)).toEqual(["2025", "2024", "Year not given"]);
    });
});
