import { one, run } from "@/lib/db";
import { publish } from "@/lib/realtime";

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

export const notifyUser = async (userId: number, notification: NewNotification) => {
    const actorId = notification.actorId ?? null;
    if (actorId === userId) return;
    const entityType = notification.entityType ?? "", entityId = notification.entityId ?? null;

    const duplicate = await one(`
        SELECT 1 FROM notifications
        WHERE user_id = $1 AND type = $2 AND actor_id IS NOT DISTINCT FROM $3
          AND entity_type = $4 AND entity_id IS NOT DISTINCT FROM $5 AND read_at IS NULL
    `, [userId, notification.type, actorId, entityType, entityId]);
    if (duplicate) return;

    await run(
        "INSERT INTO notifications (user_id, type, actor_id, entity_type, entity_id, data) VALUES ($1, $2, $3, $4, $5, $6)",
        [userId, notification.type, actorId, entityType, entityId, JSON.stringify(notification.data ?? {})],
    );
    publish(userId, { kind: "notification" });
}
