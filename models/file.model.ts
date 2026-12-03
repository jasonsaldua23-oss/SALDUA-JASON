import { one, run } from "@/lib/db";

export type FileKind = "photo" | "banner" | "post_image";
export type ImageMime = "image/jpeg" | "image/png" | "image/webp";

export interface IFile {
    id: string,
    ownerId: number,
    kind: FileKind,
    mime: ImageMime,
    size: number,
}

export const insertFile = async (file: IFile) => {
    await run("INSERT INTO files (id, owner_id, kind, mime, size) VALUES ($1, $2, $3, $4, $5)", [file.id, file.ownerId, file.kind, file.mime, file.size]);
}

export const findFile = async (id: string) => {
    const row = await one<{ id: string, owner_id: number, kind: FileKind, mime: ImageMime, size: number }>(
        "SELECT id, owner_id, kind, mime, size FROM files WHERE id = $1",
        [id],
    );
    return row ? { id: row.id, ownerId: row.owner_id, kind: row.kind, mime: row.mime, size: row.size } satisfies IFile : undefined;
}

export const deleteFileRow = async (id: string) => {
    await run("DELETE FROM files WHERE id = $1", [id]);
}
