// Proof of certificates and licences, and career services' review of it.
import { all, one, run, scalar, tx } from "@/lib/db";
import { nowIso } from "@/lib/time";

export type EvidenceMime = "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
export type EvidenceStatus = "pending" | "approved" | "returned";

export interface IEvidence {
    certificationId: number,
    userId: number,
    fileId: string,
    mime: EvidenceMime,
    size: number,
    status: EvidenceStatus,
    reviewNote: string,
    reviewedAt: string | null,
    createdAt: string,
}

const COLUMNS = `certification_id AS "certificationId", user_id AS "userId", file_id AS "fileId", mime, size, status, review_note AS "reviewNote",
                 reviewed_at AS "reviewedAt", created_at AS "createdAt"`;

export const getEvidence = (certificationId: number) =>
    one<IEvidence>(`SELECT ${COLUMNS} FROM certification_evidence WHERE certification_id = $1`, [certificationId]);

export const findEvidenceByFile = (fileId: string) =>
    one<IEvidence>(`SELECT ${COLUMNS} FROM certification_evidence WHERE file_id = $1`, [fileId]);

// a person's proofs, keyed by certification
export const evidenceByCertification = async (userId: number) =>
    new Map((await all<IEvidence>(`SELECT ${COLUMNS} FROM certification_evidence WHERE user_id = $1`, [userId]))
        .map((evidence) => [evidence.certificationId, evidence]));

// the certification must be the person's own
export const ownsCertification = async (userId: number, certificationId: number) =>
    !!(await one("SELECT 1 FROM certifications WHERE id = $1 AND user_id = $2", [certificationId, userId]));

// a new proof (or a replacement) waits for review again; returns the file it replaced, to remove from disk
export const saveEvidence = (evidence: Pick<IEvidence, "certificationId" | "userId" | "fileId" | "mime" | "size">) =>
    tx(async () => {
        const previous = await getEvidence(evidence.certificationId);
        await run(`
            INSERT INTO certification_evidence (certification_id, user_id, file_id, mime, size, status, review_note, reviewed_by, reviewed_at, created_at)
            VALUES ($1, $2, $3, $4, $5, 'pending', '', NULL, NULL, $6)
            ON CONFLICT(certification_id) DO UPDATE SET file_id = excluded.file_id, mime = excluded.mime, size = excluded.size, status = 'pending',
                review_note = '', reviewed_by = NULL, reviewed_at = NULL, created_at = excluded.created_at
        `, [evidence.certificationId, evidence.userId, evidence.fileId, evidence.mime, evidence.size, nowIso()]);
        return previous?.fileId;
    });

// returns the removed file's id, to remove from disk
export const deleteEvidence = async (userId: number, certificationId: number) => {
    const evidence = await getEvidence(certificationId);
    if (!evidence || evidence.userId !== userId) return undefined;
    await run("DELETE FROM certification_evidence WHERE certification_id = $1", [certificationId]);
    return evidence.fileId;
}

// every proof file a person has, e.g. before their account is deleted
export const listEvidenceFiles = (userId: number) =>
    all<{ fileId: string, mime: EvidenceMime }>('SELECT file_id AS "fileId", mime FROM certification_evidence WHERE user_id = $1', [userId]);

// only a proof still waiting can be decided, so two reviewers cannot decide the same one
export const reviewEvidence = async (certificationId: number, reviewerId: number, decision: "approved" | "returned", note: string) =>
    (await run(`
        UPDATE certification_evidence SET status = $1, review_note = $2, reviewed_by = $3, reviewed_at = $4 WHERE certification_id = $5 AND status = 'pending'
    `, [decision, note, reviewerId, nowIso(), certificationId])).changes > 0;

// a changed certificate (another credential) needs its proof checked again
export const resetEvidence = async (certificationId: number) => {
    await run(`
        UPDATE certification_evidence SET status = 'pending', review_note = '', reviewed_by = NULL, reviewed_at = NULL
        WHERE certification_id = $1 AND status <> 'pending'
    `, [certificationId]);
}

export const countPendingEvidence = async () =>
    (await scalar<number>(`
        SELECT COUNT(*) FROM certification_evidence e JOIN users u ON u.id = e.user_id WHERE e.status = 'pending' AND u.status <> 'suspended'
    `)) ?? 0;

export type EvidenceQueueItem = IEvidence & {
    firstName: string, lastName: string, slug: string, email: string, program: string | null, gradYear: number | null,
    credentialName: string, issuer: string, issuedMonth: string | null, expiresMonth: string | null, credentialRef: string, url: string,
};

// waiting proofs first (oldest first), then the most recently decided ones
export const listEvidenceQueue = (show: "pending" | "decided") =>
    all<EvidenceQueueItem>(`
        SELECT e.certification_id AS "certificationId", e.user_id AS "userId", e.file_id AS "fileId", e.mime, e.size, e.status, e.review_note AS "reviewNote",
               e.reviewed_at AS "reviewedAt", e.created_at AS "createdAt",
               u.first_name AS "firstName", u.last_name AS "lastName", u.slug, u.email, pr.program, pr.grad_year AS "gradYear",
               cr.name AS "credentialName", c.issuer, c.issued_month AS "issuedMonth", c.expires_month AS "expiresMonth", c.credential_ref AS "credentialRef", c.url
        FROM certification_evidence e
        JOIN certifications c ON c.id = e.certification_id
        JOIN credentials cr ON cr.id = c.credential_id
        JOIN users u ON u.id = e.user_id
        LEFT JOIN profiles pr ON pr.user_id = u.id
        WHERE ${show === "pending" ? "e.status = 'pending' AND u.status <> 'suspended'" : "e.status <> 'pending'"}
        ORDER BY ${show === "pending" ? "e.created_at" : "e.reviewed_at DESC"}
        LIMIT 100
    `);
