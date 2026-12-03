import getDb from "@/lib/db";
import { IUser, upsertUser } from "./user.model";
export interface IComment{
    id:number,
    postId:number,
    textMessage:string,
    user:IUser,
    createdAt:string,
    updatedAt:string
}

interface CommentRow{
    id:number,
    post_id:number,
    text_message:string,
    user_id:string,
    first_name:string,
    last_name:string,
    profile_photo:string,
    created_at:string,
    updated_at:string
}

const selectComments = `
    SELECT c.id, c.post_id, c.text_message, c.created_at, c.updated_at,
           u.user_id, u.first_name, u.last_name, u.profile_photo
    FROM comments c
    JOIN users u ON u.user_id = c.user_id
`;

const toComment = (row:CommentRow):IComment => ({
    id:row.id,
    postId:row.post_id,
    textMessage:row.text_message,
    user:{
        userId:row.user_id,
        firstName:row.first_name,
        lastName:row.last_name,
        profilePhoto:row.profile_photo
    },
    createdAt:row.created_at,
    updatedAt:row.updated_at
});

export const createComment = (postId:number, textMessage:string, user:IUser) => {
    const db = getDb();
    const insert = db.transaction(() => {
        upsertUser(user);
        return db.prepare(
            "INSERT INTO comments (post_id, user_id, text_message) VALUES (?, ?, ?)"
        ).run(postId, user.userId, textMessage);
    });
    return Number(insert().lastInsertRowid);
}

// newest first
export const getCommentsByPostId = (postId:number):IComment[] => {
    const rows = getDb().prepare(
        `${selectComments} WHERE c.post_id = ? ORDER BY c.created_at DESC, c.id DESC`
    ).all(postId) as CommentRow[];
    return rows.map(toComment);
}

// newest first
export const getAllComments = ():IComment[] => {
    const rows = getDb().prepare(
        `${selectComments} ORDER BY c.created_at DESC, c.id DESC`
    ).all() as CommentRow[];
    return rows.map(toComment);
}
