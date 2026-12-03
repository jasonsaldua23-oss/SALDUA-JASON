import { all, one, pluck, run, scalar, tx } from "@/lib/db";
import { normalizeCredential } from "@/lib/catalogue";

export interface ICertification {
    id: number,
    credentialId: number,
    name: string,
    issuer: string,
    issuedMonth: string | null,
    expiresMonth: string | null,
    credentialRef: string,
    url: string,
}

type CertificationInput = Omit<ICertification, "id" | "credentialId">;

export const listCertifications = (userId: number) =>
    all<ICertification>(`
        SELECT c.id, c.credential_id AS "credentialId", cr.name, c.issuer, c.issued_month AS "issuedMonth",
               c.expires_month AS "expiresMonth", c.credential_ref AS "credentialRef", c.url
        FROM certifications c JOIN credentials cr ON cr.id = c.credential_id
        WHERE c.user_id = $1
        ORDER BY COALESCE(c.issued_month, '0000') DESC, cr.name
    `, [userId]);

// names offered as suggestions: the reviewed catalogue only, not what other members typed
export const listCredentialSuggestions = () =>
    pluck<string>("SELECT name FROM credentials WHERE active = 1 AND created_by IS NULL ORDER BY name");

export const credentialIdFor = async (name: string, userId: number) => {
    const normalized = normalizeCredential(name);
    await run(
        "INSERT INTO credentials (name, normalized_name, created_by) VALUES ($1, $2, $3) ON CONFLICT (normalized_name) DO NOTHING",
        [name.trim(), normalized, userId],
    );
    return (await scalar<number>("SELECT id FROM credentials WHERE normalized_name = $1", [normalized]))!;
}

export type SaveCertificationResult = "saved" | "duplicate" | "not_found";

export const saveCertification = (userId: number, input: CertificationInput, id?: number): Promise<SaveCertificationResult> =>
    tx(async (): Promise<SaveCertificationResult> => {
        const credentialId = await credentialIdFor(input.name, userId);
        const duplicate = await one(
            "SELECT id FROM certifications WHERE user_id = $1 AND credential_id = $2 AND id IS DISTINCT FROM $3",
            [userId, credentialId, id ?? null],
        );
        if (duplicate) return "duplicate";

        if (id === undefined) {
            await run(`
                INSERT INTO certifications (user_id, credential_id, issuer, issued_month, expires_month, credential_ref, url)
                VALUES ($1, $2, $3, $4, $5, $6, $7)
            `, [userId, credentialId, input.issuer, input.issuedMonth, input.expiresMonth, input.credentialRef, input.url]);
            return "saved";
        }
        const changed = (await run(`
            UPDATE certifications SET credential_id = $1, issuer = $2, issued_month = $3,
                   expires_month = $4, credential_ref = $5, url = $6
            WHERE id = $7 AND user_id = $8
        `, [credentialId, input.issuer, input.issuedMonth, input.expiresMonth, input.credentialRef, input.url, id, userId])).changes;
        return changed ? "saved" : "not_found";
    });

// which catalogue credential one of a person's certifications is
export const credentialOf = (userId: number, id: number) =>
    scalar<number>("SELECT credential_id FROM certifications WHERE id = $1 AND user_id = $2", [id, userId]);

export const findCertification = (userId: number, id: number) =>
    one<ICertification>(`
        SELECT c.id, c.credential_id AS "credentialId", cr.name, c.issuer, c.issued_month AS "issuedMonth",
               c.expires_month AS "expiresMonth", c.credential_ref AS "credentialRef", c.url
        FROM certifications c JOIN credentials cr ON cr.id = c.credential_id
        WHERE c.id = $1 AND c.user_id = $2
    `, [id, userId]);

export const deleteCertification = async (userId: number, id: number) =>
    (await run("DELETE FROM certifications WHERE id = $1 AND user_id = $2", [id, userId])).changes > 0;
