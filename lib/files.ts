// Uploaded images: checked by their content (not their name), stored outside the public folder,
// and served only through /api/files/<id> to signed-in members.
import fs from "fs";
import path from "path";
import { randomBytes } from "crypto";
import { DEFAULT_DB_PATH } from "@/lib/db";
import { deleteFileRow, findFile, insertFile, type FileKind, type ImageMime } from "@/models/file.model";

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

// uploads live next to the database file (data/uploads), so each database has its own
export const uploadDir = () =>
    process.env.UPLOAD_DIR || path.join(path.dirname(process.env.DATABASE_PATH || DEFAULT_DB_PATH), "uploads");

const IMAGE_TYPES: { mime: ImageMime, ext: string, matches: (bytes: Buffer) => boolean }[] = [
    { mime: "image/jpeg", ext: "jpg", matches: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
    { mime: "image/png", ext: "png", matches: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
    { mime: "image/webp", ext: "webp", matches: (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP" },
];

export const detectImageType = (bytes: Buffer) => IMAGE_TYPES.find((type) => type.matches(bytes));

const extFor = (mime: ImageMime) => IMAGE_TYPES.find((type) => type.mime === mime)!.ext;
const filePath = (id: string, mime: ImageMime) => path.join(uploadDir(), `${id}.${extFor(mime)}`);

export const FILE_ID = /^[a-f0-9]{32}$/;
export const fileUrl = (id: string | null | undefined) => (id ? `/api/files/${id}` : null);

export type SaveImageResult = { ok: true, id: string } | { ok: false, error: string };

export const saveImageUpload = async (file: FormDataEntryValue | null, ownerId: number, kind: FileKind): Promise<SaveImageResult> => {
    if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose an image to upload." };
    if (file.size > MAX_UPLOAD_BYTES) return { ok: false, error: "Use an image of 4 MB or less." };

    const bytes = Buffer.from(await file.arrayBuffer());
    const type = detectImageType(bytes);
    if (!type) return { ok: false, error: "Use a JPG, PNG or WebP image." };

    const id = randomBytes(16).toString("hex");
    fs.mkdirSync(uploadDir(), { recursive: true });
    fs.writeFileSync(filePath(id, type.mime), bytes);
    await insertFile({ id, ownerId, kind, mime: type.mime, size: bytes.length });
    return { ok: true, id };
}

export const readUpload = async (id: string) => {
    if (!FILE_ID.test(id)) return undefined;
    const file = await findFile(id);
    if (!file) return undefined;
    try {
        return { file, bytes: fs.readFileSync(filePath(file.id, file.mime)) };
    } catch {
        return undefined;
    }
}

export const removeUploadFile = (id: string, mime: ImageMime) => {
    fs.rmSync(filePath(id, mime), { force: true });
}

export const deleteUpload = async (id: string | null | undefined) => {
    if (!id) return;
    const file = await findFile(id);
    if (!file) return;
    await deleteFileRow(id);
    removeUploadFile(file.id, file.mime);
}
