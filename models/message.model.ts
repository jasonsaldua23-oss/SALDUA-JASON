import { all, one, run, scalar, tx } from "@/lib/db";
import { nowIso } from "@/lib/time";
import { PERSON_COLUMNS, type IPersonCard } from "./connection.model";

export interface IMessage {
    id: number,
    senderId: number,
    body: string,
    createdAt: string,
}

export interface IConversationSummary {
    id: number,
    other: IPersonCard,
    lastMessage: IMessage,
    unread: number,
}

export const findDirectConversation = (a: number, b: number) =>
    scalar<number>(`
        SELECT m1.conversation_id FROM conversation_members m1
        JOIN conversation_members m2 ON m2.conversation_id = m1.conversation_id AND m2.user_id = $1
        WHERE m1.user_id = $2
          AND (SELECT COUNT(*) FROM conversation_members m3 WHERE m3.conversation_id = m1.conversation_id) = 2
        LIMIT 1
    `, [b, a]);

export const createConversation = (a: number, b: number) =>
    tx(async () => {
        // Serialize direct-conversation creation for this pair so concurrent sends never create duplicate threads
        const lo = Math.min(a, b), hi = Math.max(a, b);
        await run("SELECT pg_advisory_xact_lock(hashtext($1))", [`dm:${lo}:${hi}`]);
        const existing = await findDirectConversation(a, b);
        if (existing) return existing;
        const id = (await scalar<number>("INSERT INTO conversations DEFAULT VALUES RETURNING id"))!;
        await run("INSERT INTO conversation_members (conversation_id, user_id) VALUES ($1, $2)", [id, a]);
        await run("INSERT INTO conversation_members (conversation_id, user_id) VALUES ($1, $2)", [id, b]);
        return id;
    });

export const isMember = async (conversationId: number, userId: number) =>
    !!(await one("SELECT 1 FROM conversation_members WHERE conversation_id = $1 AND user_id = $2", [conversationId, userId]));

export const otherMemberId = (conversationId: number, userId: number) =>
    scalar<number>("SELECT user_id FROM conversation_members WHERE conversation_id = $1 AND user_id <> $2", [conversationId, userId]);

export const sendMessage = (conversationId: number, senderId: number, body: string) =>
    tx(async () => {
        const now = nowIso();
        const id = (await scalar<number>(
            "INSERT INTO messages (conversation_id, sender_id, body, created_at) VALUES ($1, $2, $3, $4) RETURNING id",
            [conversationId, senderId, body, now],
        ))!;
        await run("UPDATE conversations SET last_message_at = $1 WHERE id = $2", [now, conversationId]);
        await run("UPDATE conversation_members SET last_read_at = $1 WHERE conversation_id = $2 AND user_id = $3", [now, conversationId, senderId]);
        return id;
    });

export const markConversationRead = async (conversationId: number, userId: number) => {
    await run("UPDATE conversation_members SET last_read_at = $1 WHERE conversation_id = $2 AND user_id = $3", [nowIso(), conversationId, userId]);
}

export const countUnreadIn = async (conversationId: number, userId: number) =>
    (await scalar<number>(`
        SELECT COUNT(*) FROM messages x JOIN conversation_members me ON me.conversation_id = x.conversation_id AND me.user_id = $1
        WHERE x.conversation_id = $2 AND x.sender_id <> $1 AND x.created_at > COALESCE(me.last_read_at, '')
    `, [userId, conversationId])) ?? 0;

export const lastReadAt = async (conversationId: number, userId: number) =>
    (await scalar<string | null>("SELECT last_read_at FROM conversation_members WHERE conversation_id = $1 AND user_id = $2", [conversationId, userId])) ?? null;

export const listMessages = async (conversationId: number, limit = 300) =>
    (await all<IMessage>(`
        SELECT id, sender_id AS "senderId", body, created_at AS "createdAt" FROM messages
        WHERE conversation_id = $1 ORDER BY created_at DESC, id DESC LIMIT $2
    `, [conversationId, limit])).reverse();

export const listConversations = async (userId: number): Promise<IConversationSummary[]> => {
    const rows = await all<IPersonCard & { conversationId: number, mId: number, mSender: number, mBody: string, mAt: string, unread: number }>(`
        SELECT c.id AS "conversationId", ${PERSON_COLUMNS},
               lm.id AS "mId", lm.sender_id AS "mSender", lm.body AS "mBody", lm.created_at AS "mAt",
               (SELECT COUNT(*) FROM messages x WHERE x.conversation_id = c.id AND x.sender_id <> $1
                  AND x.created_at > COALESCE(me.last_read_at, '')) AS unread
        FROM conversation_members me
        JOIN conversations c ON c.id = me.conversation_id
        JOIN conversation_members them ON them.conversation_id = c.id AND them.user_id <> me.user_id
        JOIN users u ON u.id = them.user_id
        LEFT JOIN profiles pr ON pr.user_id = u.id
        JOIN messages lm ON lm.id = (SELECT id FROM messages WHERE conversation_id = c.id ORDER BY created_at DESC, id DESC LIMIT 1)
        WHERE me.user_id = $1
        ORDER BY c.last_message_at DESC
    `, [userId]);

    return rows.map((row) => ({
        id: row.conversationId,
        other: {
            id: row.id, slug: row.slug, firstName: row.firstName, lastName: row.lastName, role: row.role,
            headline: row.headline, photoFileId: row.photoFileId, program: row.program, gradYear: row.gradYear,
        },
        lastMessage: { id: row.mId, senderId: row.mSender, body: row.mBody, createdAt: row.mAt },
        unread: row.unread,
    }));
}

export const countUnreadConversations = async (userId: number) =>
    (await scalar<number>(`
        SELECT COUNT(*) FROM conversation_members me
        WHERE me.user_id = $1 AND EXISTS (
            SELECT 1 FROM messages x WHERE x.conversation_id = me.conversation_id AND x.sender_id <> me.user_id
              AND x.created_at > COALESCE(me.last_read_at, ''))
    `, [userId])) ?? 0;
