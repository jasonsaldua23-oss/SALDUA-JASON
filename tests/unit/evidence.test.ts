import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedCatalogue } from "@/lib/catalogue";
import { scalar } from "@/lib/db";
import { detectEvidenceType, evidenceDir, readEvidenceFile, removeEvidence, saveEvidenceUpload } from "@/lib/evidence";
import { buildSnapshot, matchFor } from "@/lib/jobs";
import { saveCertification } from "@/models/certification.model";
import { countPendingEvidence, evidenceByCertification, getEvidence, listEvidenceQueue, resetEvidence, reviewEvidence } from "@/models/evidence.model";
import { createJob, getJob } from "@/models/job.model";
import { findUserById } from "@/models/user.model";
import { makeAlumni } from "./helpers";

const PNG = Buffer.from("89504e470d0a1a0a0000000d4948445200000001000000010806000000", "hex");
const PDF = Buffer.from("%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n", "latin1");
const file = (bytes: Buffer, name: string) => new File([new Uint8Array(bytes)], name);

let uploads: string;
beforeAll(async () => {
    await seedCatalogue();
    uploads = fs.mkdtempSync(path.join(os.tmpdir(), "skillbridge-evidence-"));
    process.env.UPLOAD_DIR = uploads;
});
afterAll(() => fs.rmSync(uploads, { recursive: true, force: true }));

const certificationOf = async (userId: number, name = "PRC Nurse License") => {
    await saveCertification(userId, { name, issuer: "Professional Regulation Commission", issuedMonth: "2023-08", expiresMonth: null, credentialRef: "0123456", url: "" });
    return (await scalar<number>("SELECT id FROM certifications WHERE user_id = $1 ORDER BY id DESC LIMIT 1", [userId]))!;
};

describe("proof of certificates", () => {
    it("recognizes photos and PDFs by their content, not their name", () => {
        expect(detectEvidenceType(PNG)).toBe("image/png");
        expect(detectEvidenceType(PDF)).toBe("application/pdf");
        expect(detectEvidenceType(Buffer.from("MZ executable"))).toBeUndefined();
    });

    it("accepts a proof only for your own certificate, in an allowed type and size", async () => {
        const me = await makeAlumni(), other = await makeAlumni();
        const cert = await certificationOf(me);
        expect(await saveEvidenceUpload(file(PDF, "licence.pdf"), other, cert)).toEqual({ ok: false, error: "This certificate is not in your profile." });
        expect(await saveEvidenceUpload(file(Buffer.from("hello"), "licence.pdf"), me, cert)).toMatchObject({ ok: false });
        expect(await saveEvidenceUpload(file(Buffer.alloc(4 * 1024 * 1024 + 1), "big.pdf"), me, cert)).toEqual({ ok: false, error: "Use a file of 4 MB or less." });

        const saved = await saveEvidenceUpload(file(PDF, "licence.pdf"), me, cert);
        expect(saved.ok).toBe(true);
        const ev = await getEvidence(cert);
        expect(ev).toMatchObject({ status: "pending", mime: "application/pdf", userId: me });
        expect(readEvidenceFile(ev!.fileId, "application/pdf")?.equals(PDF)).toBe(true);
    });

    it("replaces an earlier proof (removing its file) and waits for review again", async () => {
        const me = await makeAlumni();
        const cert = await certificationOf(me);
        await saveEvidenceUpload(file(PDF, "old.pdf"), me, cert);
        const first = (await getEvidence(cert))!.fileId;
        expect(await reviewEvidence(cert, me, "approved", "")).toBe(true);
        await saveEvidenceUpload(file(PNG, "new.png"), me, cert);
        expect(await getEvidence(cert)).toMatchObject({ status: "pending", mime: "image/png" });
        expect(fs.existsSync(path.join(evidenceDir(), `${first}.pdf`))).toBe(false);

        expect(await removeEvidence(me, cert)).toBe(true);
        expect(await getEvidence(cert)).toBeUndefined();
        expect(fs.readdirSync(evidenceDir()).some((name) => name.startsWith(first))).toBe(false);
    });

    it("lets one decision stand, lists the queue, and resets a changed certificate", async () => {
        const me = await makeAlumni({ firstName: "Queue" });
        const cert = await certificationOf(me);
        await saveEvidenceUpload(file(PNG, "proof.png"), me, cert);
        const waiting = await countPendingEvidence();
        const pendingQueue = await listEvidenceQueue("pending");
        expect(pendingQueue.map((item) => item.certificationId)).toContain(cert);
        expect(pendingQueue.find((item) => item.certificationId === cert)).toMatchObject({ firstName: "Queue", credentialRef: "0123456" });

        expect(await reviewEvidence(cert, me, "returned", "Blurry photo")).toBe(true);
        expect(await reviewEvidence(cert, me, "approved", "")).toBe(false);   // already decided
        expect(await getEvidence(cert)).toMatchObject({ status: "returned", reviewNote: "Blurry photo" });
        expect(await countPendingEvidence()).toBe(waiting - 1);

        await resetEvidence(cert);
        expect(await getEvidence(cert)).toMatchObject({ status: "pending", reviewNote: "" });
    });

    it("tells employers in an application which certificates were checked, never the file", async () => {
        const me = await makeAlumni();
        const checked = await certificationOf(me, "PRC Nurse License");
        await certificationOf(me, "Basic Life Support (BLS) certificate");
        await saveEvidenceUpload(file(PDF, "licence.pdf"), me, checked);
        await reviewEvidence(checked, me, "approved", "");
        expect((await evidenceByCertification(me)).get(checked)?.status).toBe("approved");

        const poster = await makeAlumni();
        const jobId = await createJob(poster, {
            orgName: "Hospital", title: "Staff Nurse", description: "Ward nursing duties on rotating shifts.", careerArea: "Healthcare & Nursing",
            region: "Bulacan", location: "", workMode: "onsite", jobType: "full_time", minYears: 0, salary: "", closesOn: null, skills: [], credentials: [],
        });
        const job = (await getJob(jobId))!;
        const snapshot = await buildSnapshot((await findUserById(me))!, await matchFor(me, job));
        expect(snapshot.certifications).toEqual(expect.arrayContaining([
            expect.objectContaining({ name: "PRC Nurse License", checked: true }),
            expect.objectContaining({ checked: false }),
        ]));
        expect(JSON.stringify(snapshot)).not.toContain((await getEvidence(checked))!.fileId);
    });
});
