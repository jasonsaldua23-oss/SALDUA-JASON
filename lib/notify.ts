import { one, run } from "@/lib/db";
import { publish } from "@/lib/realtime";
import { nowIso } from "@/lib/time";

export type NotificationType =
    | "reaction" | "comment" | "repost"
    | "connection_request" | "connection_accepted"
    | "job_match" | "job_invite" | "application_received" | "application_status"
    | "mentorship_request" | "mentorship_accepted" | "mentorship_declined" | "mentorship_ended"
    | "session_proposed" | "session_confirmed" | "session_cancelled"
    | "verified"
    | "evidence_reviewed"
    | "event_changed" | "event_cancelled";

export type NewNotification = {
    type: NotificationType,
    actorId?: number | null,
    entityType?: string,
    entityId?: number | null,
    data?: Record<string, unknown>,
};

// State-changing notifications update the existing unread row with the latest payload rather than dropping the update.
const REPLACE_UNREAD = new Set<NotificationType>(["application_status", "evidence_reviewed", "event_changed"]);
// Distinct session updates on the same mentorship should each be delivered.
const NO_DEDUP = new Set<NotificationType>(["session_proposed", "session_confirmed", "session_cancelled"]);

export const notifyUser = async (userId: number, notification: NewNotification) => {
    const actorId = notification.actorId ?? null;
    if (actorId === userId) return;
    const entityType = notification.entityType ?? "", entityId = notification.entityId ?? null;
    const payload = JSON.stringify(notification.data ?? {});

    if (!NO_DEDUP.has(notification.type)) {
        const duplicate = await one<{ id: number }>(`
            SELECT id FROM notifications
            WHERE user_id = $1 AND type = $2 AND actor_id IS NOT DISTINCT FROM $3
              AND entity_type = $4 AND entity_id IS NOT DISTINCT FROM $5 AND read_at IS NULL
        `, [userId, notification.type, actorId, entityType, entityId]);
        if (duplicate) {
            if (REPLACE_UNREAD.has(notification.type)) {
                await run("UPDATE notifications SET data = $1, created_at = $2 WHERE id = $3", [payload, nowIso(), duplicate.id]);
                publish(userId, { kind: "notification" });
            }
            return;
        }
    }

    await run(
        "INSERT INTO notifications (user_id, type, actor_id, entity_type, entity_id, data) VALUES ($1, $2, $3, $4, $5, $6)",
        [userId, notification.type, actorId, entityType, entityId, payload],
    );
    publish(userId, { kind: "notification" });
}
