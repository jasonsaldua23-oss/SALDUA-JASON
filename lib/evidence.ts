// Proof files: a photo (JPG, PNG, WebP) or PDF of a certificate or licence, at most 4 MB, checked by its content,
// stored in uploads/evidence/ and served only to its owner and career services (app/api/evidence/[id]).
import fs from "fs";
import path from "path";
import { randomBytes } from "crypto";
import { MAX_UPLOAD_BYTES, detectImageType, uploadDir } from "@/lib/files";
import { deleteEvidence, ownsCertification, saveEvidence, type EvidenceMime } from "@/models/evidence.model";

const EXTENSIONS: Record<EvidenceMime, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

export const evidenceDir = () => path.join(uploadDir(), "evidence");
const evidencePath = (fileId: string, mime: EvidenceMime) => path.join(evidenceDir(), `${fileId}.${EXTENSIONS[mime]}`);

export const EVIDENCE_FILE_ID = /^[a-f0-9]{32}$/;

// what the file really is, from its first bytes (its name and declared type are ignored)
export const detectEvidenceType = (bytes: Buffer): EvidenceMime | undefined =>
    detectImageType(bytes)?.mime ?? (bytes.subarray(0, 5).toString("latin1") === "%PDF-" ? "application/pdf" : undefined);

export type SaveEvidenceResult = { ok: true, fileId: string } | { ok: false, error: string };

export const saveEvidenceUpload = async (file: FormDataEntryValue | null, userId: number, certificationId: number): Promise<SaveEvidenceResult> => {
    if (!(await ownsCertification(userId, certificationId))) return { ok: false, error: "This certificate is not in your profile." };
    if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a photo or PDF of your certificate." };
    if (file.size > MAX_UPLOAD_BYTES) return { ok: false, error: "Use a file of 4 MB or less." };

    const bytes = Buffer.from(await file.arrayBuffer());
    const mime = detectEvidenceType(bytes);
    if (!mime) return { ok: false, error: "Use a JPG, PNG or WebP photo, or a PDF." };

    const fileId = randomBytes(16).toString("hex");
    fs.mkdirSync(evidenceDir(), { recursive: true });
    fs.writeFileSync(evidencePath(fileId, mime), bytes);
    const replaced = await saveEvidence({ certificationId, userId, fileId, mime, size: bytes.length });
    if (replaced) removeEvidenceFile(replaced);
    return { ok: true, fileId };
}

// removes a proof file from disk, whatever its type
export const removeEvidenceFile = (fileId: string) => {
    if (!EVIDENCE_FILE_ID.test(fileId)) return;
    for (const ext of Object.values(EXTENSIONS)) fs.rmSync(path.join(evidenceDir(), `${fileId}.${ext}`), { force: true });
}

export const removeEvidence = async (userId: number, certificationId: number) => {
    const fileId = await deleteEvidence(userId, certificationId);
    if (fileId) removeEvidenceFile(fileId);
    return !!fileId;
}

export const readEvidenceFile = (fileId: string, mime: EvidenceMime) => {
    if (!EVIDENCE_FILE_ID.test(fileId)) return undefined;
    try {
        return fs.readFileSync(evidencePath(fileId, mime));
    } catch {
        return undefined;
    }
}
