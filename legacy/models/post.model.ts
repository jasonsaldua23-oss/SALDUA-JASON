import getDb from "@/lib/db";
import { IUser, upsertUser } from "./user.model";
import { IComment, getAllComments } from "./comment.model";
export interface IPost{
    id:number,
    description:string,
    user:IUser,
    imageUrl:string,
    likes:string[],
    comments:IComment[],
    createdAt:string,
    updatedAt:string
}

interface PostRow{
    id:number,
    description:string,
    image_url:string,
    user_id:string,
    first_name:string,
    last_name:string,
    profile_photo:string,
    created_at:string,
    updated_at:string
}

export const createPost = (description:string, user:IUser, imageUrl = "") => {
    const db = getDb();
    const insert = db.transaction(() => {
        upsertUser(user);
        return db.prepare(
            "INSERT INTO posts (user_id, description, image_url) VALUES (?, ?, ?)"
        ).run(user.userId, description, imageUrl);
    });
    return Number(insert().lastInsertRowid);
}

export const getPostOwnerId = (postId:number) => {
    const row = getDb().prepare("SELECT user_id FROM posts WHERE id = ?").get(postId) as { user_id:string } | undefined;
    return row?.user_id;
}

// newest first, with likes and comments (newest first) attached
export const getAllPosts = ():IPost[] => {
    const db = getDb();
    const rows = db.prepare(`
        SELECT p.id, p.description, p.image_url, p.created_at, p.updated_at,
               u.user_id, u.first_name, u.last_name, u.profile_photo
        FROM posts p
        JOIN users u ON u.user_id = p.user_id
        ORDER BY p.created_at DESC, p.id DESC
    `).all() as PostRow[];
    const likes = db.prepare(
        "SELECT post_id, user_id FROM post_likes ORDER BY created_at, rowid"
    ).all() as { post_id:number, user_id:string }[];
    const comments = getAllComments();

    return rows.map((row) => ({
        id:row.id,
        description:row.description,
        imageUrl:row.image_url,
        user:{
            userId:row.user_id,
            firstName:row.first_name,
            lastName:row.last_name,
            profilePhoto:row.profile_photo
        },
        likes:likes.filter((like) => like.post_id === row.id).map((like) => like.user_id),
        comments:comments.filter((comment) => comment.postId === row.id),
        createdAt:row.created_at,
        updatedAt:row.updated_at
    }));
}

// likes and comments are removed by ON DELETE CASCADE
export const deletePost = (postId:number) => {
    getDb().prepare("DELETE FROM posts WHERE id = ?").run(postId);
}

export const getLikes = (postId:number):string[] => {
    const rows = getDb().prepare(
        "SELECT user_id FROM post_likes WHERE post_id = ? ORDER BY created_at, rowid"
    ).all(postId) as { user_id:string }[];
    return rows.map((row) => row.user_id);
}

export const likePost = (postId:number, userId:string) => {
    getDb().prepare(
        "INSERT OR IGNORE INTO post_likes (post_id, user_id) VALUES (?, ?)"
    ).run(postId, userId);
}

export const unlikePost = (postId:number, userId:string) => {
    getDb().prepare(
        "DELETE FROM post_likes WHERE post_id = ? AND user_id = ?"
    ).run(postId, userId);
}
