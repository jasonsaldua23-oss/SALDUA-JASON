// The audit log: sign-ins and other security events, and every career services decision.
// Entries can only be added: database triggers refuse any change or deletion.
// Career services reads it at /admin/audit.
import { all, run, scalar } from "@/lib/db";
import { nowIso } from "@/lib/time";

export type AuditGroup = "security" | "accounts" | "moderation" | "settings" | "research";

export const AUDIT_GROUPS: Record<AuditGroup, string> = {
    security: "Sign-in and security",
    accounts: "Accounts",
    moderation: "Moderation",
    settings: "Catalogue, settings and exports",
    research: "Research evaluation",
};

export const AUDIT_ACTIONS = {
    sign_in: { group: "security", label: "Signed in" },
    sign_in_failed: { group: "security", label: "Sign-in failed: wrong email or password" },
    sign_in_locked: { group: "security", label: "Sign-in blocked: too many failed tries" },
    sign_in_suspended: { group: "security", label: "Sign-in blocked: account suspended" },
    sign_in_code_sent: { group: "security", label: "Sign-in code emailed" },
    sign_in_code_failed: { group: "security", label: "Wrong sign-in code" },
    sign_in_code_blocked: { group: "security", label: "Sign-in code blocked after 5 wrong tries" },
    sign_out: { group: "security", label: "Signed out" },
    password_changed: { group: "security", label: "Password changed" },
    password_reset: { group: "security", label: "Password reset with an emailed link" },
    devices_forgotten: { group: "security", label: "Trusted devices forgotten" },
    two_factor_enabled: { group: "security", label: "Turned on two-step sign-in" },
    two_factor_disabled: { group: "security", label: "Turned off two-step sign-in" },
    data_exported: { group: "security", label: "Downloaded their own data" },

    account_created: { group: "accounts", label: "Joined Skillbridge" },
    account_verified: { group: "accounts", label: "Account verified" },
    account_sent_back: { group: "accounts", label: "Account sent back for corrections" },
    account_suspended: { group: "accounts", label: "Account suspended" },
    account_reinstated: { group: "accounts", label: "Account reinstated" },
    account_deleted: { group: "accounts", label: "Account deleted by its owner" },
    role_changed: { group: "accounts", label: "Role changed" },
    staff_account_created: { group: "accounts", label: "Staff account created" },
    staff_link_resent: { group: "accounts", label: "Password link sent again" },
    employer_invited: { group: "accounts", label: "Employer invited" },
    employer_invite_resent: { group: "accounts", label: "Employer invitation sent again" },
    employer_invite_revoked: { group: "accounts", label: "Employer invitation withdrawn" },

    post_hidden: { group: "moderation", label: "Post hidden" },
    post_shown: { group: "moderation", label: "Post shown again" },
    job_hidden: { group: "moderation", label: "Job hidden" },
    job_shown: { group: "moderation", label: "Job shown again" },
    report_kept: { group: "moderation", label: "Report closed: kept" },
    report_removed: { group: "moderation", label: "Report closed: removed" },
    evidence_approved: { group: "moderation", label: "Proof of a credential approved" },
    evidence_returned: { group: "moderation", label: "Proof of a credential returned" },

    skill_added: { group: "settings", label: "Skill added" },
    skill_retired: { group: "settings", label: "Skill retired" },
    skill_restored: { group: "settings", label: "Skill restored" },
    credential_reviewed: { group: "settings", label: "Credential reviewed" },
    credential_retired: { group: "settings", label: "Credential retired" },
    credential_restored: { group: "settings", label: "Credential restored" },
    resource_saved: { group: "settings", label: "Learning resource saved" },
    resource_removed: { group: "settings", label: "Learning resource removed" },
    match_weights_changed: { group: "settings", label: "Match weights changed" },
    two_factor_policy_changed: { group: "settings", label: "Two-step sign-in policy changed" },
    announcement_saved: { group: "settings", label: "Announcement saved" },
    announcement_removed: { group: "settings", label: "Announcement removed" },
    event_saved: { group: "settings", label: "Event saved" },
    event_removed: { group: "settings", label: "Event removed" },
    tracer_exported: { group: "settings", label: "Tracer results downloaded" },
    outcomes_exported: { group: "settings", label: "Outcome report downloaded" },
    event_attendees_exported: { group: "settings", label: "Event attendee list downloaded" },

    match_weights_frozen: { group: "research", label: "Match weights frozen for the evaluation" },
    match_weights_unfrozen: { group: "research", label: "Match weights unfrozen" },
    evaluation_cases_created: { group: "research", label: "Evaluation cases created" },
    evaluation_ratings_exported: { group: "research", label: "Evaluation ratings downloaded" },
    case_rated: { group: "research", label: "Evaluation case rated" },
    research_consent_given: { group: "research", label: "Joined the evaluation" },
    research_consent_withdrawn: { group: "research", label: "Left the evaluation" },
} as const satisfies Record<string, { group: AuditGroup, label: string }>;

export type AuditAction = keyof typeof AUDIT_ACTIONS;

export interface AuditActor { id: number, firstName: string, lastName: string, email: string }

export interface AuditTarget { type: string, id?: number | null, label?: string | null }

// how a person is named in a target: "Pia Aquino (pia@example.com)"
export const personLabel = (person: { firstName: string, lastName: string, email: string }) => `${person.firstName} ${person.lastName} (${person.email})`;

export const recordAudit = async (entry: {
    action: AuditAction,
    actor?: AuditActor | null,
    actorEmail?: string | null,
    target?: AuditTarget,
    details?: string | null,
    ip?: string | null,
}) => {
    const { actor, target } = entry;
    await run(`
        INSERT INTO audit_log (created_at, actor_id, actor_name, actor_email, action, target_type, target_id, target_label, details, ip)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    `, [
        nowIso(), actor?.id ?? null, actor ? `${actor.firstName} ${actor.lastName}` : null, (actor?.email ?? entry.actorEmail)?.slice(0, 254) ?? null,
        entry.action, target?.type ?? null, target?.id ?? null, target?.label?.slice(0, 300) ?? null, entry.details?.slice(0, 500) ?? null, entry.ip ?? null,
    ]);
}

export interface IAuditEntry {
    id: number,
    createdAt: string,
    actorId: number | null,
    actorName: string | null,
    actorEmail: string | null,
    action: string,
    label: string,
    group: AuditGroup | null,
    targetType: string | null,
    targetLabel: string | null,
    details: string | null,
    ip: string | null,
}

const PAGE_SIZE = 50;

// newest first; group narrows to one kind of entry, q searches names, emails, targets, details and IP addresses
export const listAudit = async ({ group, q, page = 1 }: { group?: AuditGroup, q?: string, page?: number }) => {
    const conditions: string[] = [];
    const params: unknown[] = [];
    const p = (v: unknown) => { params.push(v); return `$${params.length}`; };
    if (group) {
        const actions = Object.entries(AUDIT_ACTIONS).filter(([, a]) => a.group === group).map(([action]) => action);
        conditions.push(`action = ANY(${p(actions)}::text[])`);
    }
    if (q) {
        const columns = ["actor_name", "actor_email", "target_label", "details", "ip"];
        const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
        const pat = p(like);
        conditions.push(`(${columns.map((column) => `${column} ILIKE ${pat} ESCAPE '\\'`).join(" OR ")})`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const total = (await scalar<number>(`SELECT COUNT(*) FROM audit_log ${where}`, params)) ?? 0;
    const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const current = Math.min(Math.max(1, Math.floor(page)), pageCount);
    const lim = `$${params.length + 1}`, off = `$${params.length + 2}`;
    const rows = await all<{
        id: number, created_at: string, actor_id: number | null, actor_name: string | null, actor_email: string | null, action: string,
        target_type: string | null, target_label: string | null, details: string | null, ip: string | null,
    }>(`SELECT * FROM audit_log ${where} ORDER BY id DESC LIMIT ${lim} OFFSET ${off}`, [...params, PAGE_SIZE, (current - 1) * PAGE_SIZE]);

    const entries = rows.map((row): IAuditEntry => {
        const known = (AUDIT_ACTIONS as Record<string, { group: AuditGroup, label: string }>)[row.action];
        return {
            id: row.id, createdAt: row.created_at, actorId: row.actor_id, actorName: row.actor_name, actorEmail: row.actor_email,
            action: row.action, label: known?.label ?? row.action, group: known?.group ?? null,
            targetType: row.target_type, targetLabel: row.target_label, details: row.details, ip: row.ip,
        };
    });
    return { entries, total, page: current, pageCount };
}
