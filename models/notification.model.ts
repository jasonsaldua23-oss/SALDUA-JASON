import { all, run, scalar } from "@/lib/db";
import { nowIso } from "@/lib/time";
import type { NotificationType } from "@/lib/notify";

export interface INotification {
    id: number,
    type: NotificationType,
    entityType: string,
    entityId: number | null,
    data: Record<string, unknown>,
    readAt: string | null,
    createdAt: string,
    actor: { id: number, slug: string, firstName: string, lastName: string, photoFileId: string | null } | null,
}

export const listNotifications = async (userId: number, limit = 50): Promise<INotification[]> => {
    const rows = await all<{
        id: number, type: NotificationType, entity_type: string, entity_id: number | null, data: string, read_at: string | null, created_at: string,
        actor_id: number | null, slug: string, first_name: string, last_name: string, photo_file_id: string | null,
    }>(`
        SELECT n.id, n.type, n.entity_type, n.entity_id, n.data, n.read_at, n.created_at,
               u.id AS actor_id, u.slug, u.first_name, u.last_name, pr.photo_file_id
        FROM notifications n
        LEFT JOIN users u ON u.id = n.actor_id
        LEFT JOIN profiles pr ON pr.user_id = u.id
        WHERE n.user_id = $1
        ORDER BY n.created_at DESC, n.id DESC
        LIMIT $2
    `, [userId, limit]);
    return rows.map((row) => ({
        id: row.id, type: row.type, entityType: row.entity_type, entityId: row.entity_id, data: JSON.parse(row.data || "{}"),
        readAt: row.read_at, createdAt: row.created_at,
        actor: row.actor_id ? { id: row.actor_id, slug: row.slug, firstName: row.first_name, lastName: row.last_name, photoFileId: row.photo_file_id } : null,
    }));
}

export const countUnreadNotifications = async (userId: number) =>
    (await scalar<number>("SELECT COUNT(*) FROM notifications WHERE user_id = $1 AND read_at IS NULL", [userId])) ?? 0;

export const markAllNotificationsRead = async (userId: number) => {
    await run("UPDATE notifications SET read_at = $1 WHERE user_id = $2 AND read_at IS NULL", [nowIso(), userId]);
}
