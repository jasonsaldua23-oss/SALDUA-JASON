import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { seedCatalogue } from "@/lib/catalogue";
import { scalar } from "@/lib/db";
import { createAccount } from "@/lib/auth/service";
import { deleteUpload, detectImageType, readUpload, saveImageUpload, uploadDir } from "@/lib/files";
import { durationLabel, periodLabel } from "@/lib/months";
import { profileStrength } from "@/lib/profile-strength";
import { experienceSchema } from "@/lib/validation/profile";
import { listCertifications, listCredentialSuggestions, saveCertification } from "@/models/certification.model";
import { deleteExperience, listExperience, saveExperience } from "@/models/experience.model";
import { getCareerPreferences, getFullProfile, saveAlumniDetails, saveCareerPreferences, setNoneYet } from "@/models/profile.model";
import { listUserSkills, removeUserSkill, setUserSkill } from "@/models/skill.model";
import { GOOD_PASSWORD, uniqueEmail } from "./helpers";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

const member = () => createAccount({ role: "alumni", firstName: "Pia", lastName: "Aquino", email: uniqueEmail(), password: GOOD_PASSWORD, status: "active", emailVerified: true });
const skillId = async (name: string) => (await scalar<number>("SELECT id FROM skills WHERE name = $1", [name]))!;

const job = {
    title: "Production Technician", company: "Bulacan Precision Works", careerArea: "Manufacturing & Production",
    employmentType: "Full-time" as const, location: "", startMonth: "2024-01", endMonth: null, description: "",
};

beforeAll(async () => {
    await seedCatalogue();
    process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "skillbridge-uploads-"));
});

describe("experience", () => {
    it("lists the current job first, then the most recent", async () => {
        const id = await member();
        await saveExperience(id, { ...job, title: "Trainee", startMonth: "2023-01", endMonth: "2023-03" });
        await saveExperience(id, job);
        await saveExperience(id, { ...job, title: "Sales Associate", careerArea: "Other field", startMonth: "2023-06", endMonth: "2023-12" });
        expect((await listExperience(id)).map((entry) => entry.title)).toEqual(["Production Technician", "Sales Associate", "Trainee"]);
    });

    it("cannot change or remove someone else's entries", async () => {
        const owner = await member(), other = await member();
        await saveExperience(owner, job);
        const [entry] = await listExperience(owner);

        expect(await saveExperience(other, { ...job, title: "Hacked" }, entry.id)).toBe(false);
        expect(await deleteExperience(other, entry.id)).toBe(false);
        expect((await listExperience(owner))[0].title).toBe("Production Technician");
        expect(await deleteExperience(owner, entry.id)).toBe(true);
    });
});

describe("certifications", () => {
    it("matches a typed name to the catalogue credential, ignoring case and punctuation", async () => {
        const id = await member();
        const before = await scalar<number>("SELECT COUNT(*) FROM credentials");
        expect(await saveCertification(id, { name: "tesda nc ii shielded metal arc welding", issuer: "", issuedMonth: null, expiresMonth: null, credentialRef: "", url: "" })).toBe("saved");
        expect(await scalar<number>("SELECT COUNT(*) FROM credentials")).toBe(before);
        expect((await listCertifications(id))[0].name).toBe("TESDA NC II, Shielded Metal Arc Welding");
    });

    it("adds a new name to the catalogue without suggesting it to others", async () => {
        const id = await member();
        await saveCertification(id, { name: "Forklift Operator Certificate", issuer: "", issuedMonth: null, expiresMonth: null, credentialRef: "", url: "" });
        expect((await listCertifications(id))[0].name).toBe("Forklift Operator Certificate");
        expect(await listCredentialSuggestions()).not.toContain("Forklift Operator Certificate");
    });

    it("refuses listing the same credential twice", async () => {
        const id = await member();
        const cert = { name: "DOLE 40-hour Basic OSH Training", issuer: "", issuedMonth: null, expiresMonth: null, credentialRef: "", url: "" };
        expect(await saveCertification(id, cert)).toBe("saved");
        expect(await saveCertification(id, { ...cert, name: "dole 40 hour basic osh training" })).toBe("duplicate");
    });
});

describe("skills and preferences", () => {
    it("adds a skill once and changes its level", async () => {
        const id = await member();
        const machineOp = await skillId("Machine operation");
        await setUserSkill(id, machineOp, 1);
        await setUserSkill(id, machineOp, 3);
        expect(await listUserSkills(id)).toEqual([{ id: machineOp, name: "Machine operation", category: "Manufacturing & Production", level: 3 }]);
        expect(await removeUserSkill(id, machineOp)).toBe(true);
        expect(await listUserSkills(id)).toEqual([]);
    });

    it("replaces career preferences as a whole", async () => {
        const id = await member();
        await saveCareerPreferences(id, ["Computing & IT", "Drafting & Design"], ["Bulacan"]);
        await saveCareerPreferences(id, ["Computing & IT"], ["Metro Manila", "Remote / hybrid"]);
        expect(await getCareerPreferences(id)).toEqual({ careerAreas: ["Computing & IT"], regions: ["Metro Manila", "Remote / hybrid"] });
    });
});

describe("profile strength", () => {
    it("counts 'none yet' as answered and needs three skills", async () => {
        const id = await member();
        await saveAlumniDetails(id, { idNumber: "2019-00418", school: "Bulacan State University – Meneses Campus", program: "Machine Technology", gradYear: 2023 });
        const empty = profileStrength("alumni", await getFullProfile({ id, role: "alumni" }));
        expect(empty.percent).toBe(0);

        await setNoneYet(id, "experience", true);
        await setNoneYet(id, "certifications", true);
        await setUserSkill(id, await skillId("Teamwork"), 2);
        await setUserSkill(id, await skillId("Problem solving"), 2);
        const partial = profileStrength("alumni", await getFullProfile({ id, role: "alumni" }));
        expect(partial.items.filter((item) => item.done).map((item) => item.key)).toEqual(["experience", "certifications"]);

        await setUserSkill(id, await skillId("Critical thinking"), 1);
        expect(profileStrength("alumni", await getFullProfile({ id, role: "alumni" })).items.find((item) => item.key === "skills")?.done).toBe(true);
    });
});

describe("image uploads", () => {
    it("recognises images by their content, not their name", () => {
        expect(detectImageType(PNG)?.mime).toBe("image/png");
        expect(detectImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]))?.mime).toBe("image/jpeg");
        expect(detectImageType(Buffer.from("RIFF\0\0\0\0WEBPVP8 ", "latin1"))?.mime).toBe("image/webp");
        expect(detectImageType(Buffer.from("<script>alert(1)</script>"))).toBeUndefined();
    });

    it("refuses missing, oversized and non-image files", async () => {
        const id = await member();
        expect(await saveImageUpload(null, id, "photo")).toEqual({ ok: false, error: "Choose an image to upload." });
        expect(await saveImageUpload(new File(["not an image"], "photo.png", { type: "image/png" }), id, "photo"))
            .toEqual({ ok: false, error: "Use a JPG, PNG or WebP image." });
        expect(await saveImageUpload(new File([new Uint8Array(4 * 1024 * 1024 + 1)], "big.png"), id, "photo"))
            .toEqual({ ok: false, error: "Use an image of 4 MB or less." });
    });

    it("stores an image outside the public folder and removes it again", async () => {
        const id = await member();
        const result = await saveImageUpload(new File([PNG], "me.png", { type: "image/png" }), id, "photo");
        if (!result.ok) throw new Error(result.error);

        expect(fs.existsSync(path.join(uploadDir(), `${result.id}.png`))).toBe(true);
        expect((await readUpload(result.id))?.bytes.equals(PNG)).toBe(true);
        expect(await readUpload("../../etc/passwd")).toBeUndefined();

        await deleteUpload(result.id);
        expect(await readUpload(result.id)).toBeUndefined();
        expect(fs.existsSync(path.join(uploadDir(), `${result.id}.png`))).toBe(false);
    });
});

describe("dates", () => {
    it("labels periods like a CV", () => {
        const now = new Date(2026, 9, 23);
        expect(durationLabel("2023-01", "2023-03", now)).toBe("3 mos");
        expect(durationLabel("2024-01", null, now)).toBe("2 yrs 10 mos");
        expect(periodLabel("2023-06", "2024-06", now)).toBe("Jun 2023 – Jun 2024 · 1 yr 1 mo");
    });

    it("checks experience dates", () => {
        const base = { title: "Technician", company: "BPW", careerArea: "Manufacturing & Production", employmentType: "Full-time", startMonth: "2024-01" };
        expect(experienceSchema.safeParse({ ...base, current: "on" }).success).toBe(true);
        expect(experienceSchema.safeParse({ ...base, endMonth: "2023-12" }).error?.issues[0].message).toBe("The end cannot be before the start.");
        expect(experienceSchema.safeParse({ ...base }).error?.issues[0].message).toMatch(/Choose when it ended/);
        expect(experienceSchema.safeParse({ ...base, startMonth: "2999-01", current: "on" }).error?.issues[0].message).toBe("This month has not happened yet.");
        expect(experienceSchema.parse({ ...base, current: "on", endMonth: "2025-01" }).endMonth).toBeNull();
    });
});
