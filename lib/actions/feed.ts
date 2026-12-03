"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fieldErrors, formValues, type FormState } from "@/lib/forms";
import { getCurrentUser } from "@/lib/auth/session";
import { REACTION_TYPES, type ReactionType, isCommunityRole } from "@/lib/constants";
import { deleteUpload, saveImageUpload } from "@/lib/files";
import { commentSchema, postSchema, reportSchema } from "@/lib/validation/feed";
import { notifyUser } from "@/lib/notify";
import { homePathFor, isPastSignUp } from "@/lib/auth/home";
import { firstUrl, refreshLinkPreview } from "@/lib/link-preview";
import {
    addComment, createPost, deleteComment, deletePost, findComment, findPostRow, getPost, getReaction, saveReport, setReaction,
    type ReportTarget,
} from "@/models/post.model";

const NOT_VERIFIED: FormState = { message: "Career services needs to verify your account before you can post, react or comment." };
const GONE: FormState = { message: "This post is no longer available." };

const signedIn = async () => {
    const user = await getCurrentUser();
    if (!user) redirect("/login");
    if (!isPastSignUp(user) || !isCommunityRole(user.role)) redirect(homePathFor(user));
    return user;
}

const refresh = () => {
    revalidatePath("/feed");
    revalidatePath("/posts", "layout");
    revalidatePath("/u", "layout");
    revalidatePath("/search");
    revalidatePath("/admin/posts");
};

const visiblePost = async (postId: number) => {
    const row = await findPostRow(postId);
    return row && !row.hidden_at ? row : undefined;
}

export const createPostAction = async (_state: FormState, formData: FormData): Promise<FormState> => {
    const user = await signedIn();
    if (user.status !== "active") return NOT_VERIFIED;
    const values = formValues(formData);
    const parsed = postSchema.safeParse({
        body: formData.get("body") ?? undefined, linkUrl: formData.get("linkUrl") ?? undefined, repostOf: formData.get("repostOf") ?? undefined,
    });
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

    let repostOf: number | null = null;
    if (parsed.data.repostOf) {
        const target = await getPost(parsed.data.repostOf, user.id);
        if (!target || (target.isRepost && !target.original)) return GONE;
        repostOf = target.isRepost ? target.original!.id : target.id;
    }

    let imageFileId: string | null = null;
    const image = formData.get("image");
    if (image instanceof File && image.size > 0) {
        const upload = await saveImageUpload(image, user.id, "post_image");
        if (!upload.ok) return { errors: { image: [upload.error] }, values };
        imageFileId = upload.id;
    }

    if (!repostOf && !parsed.data.body && !imageFileId && !parsed.data.linkUrl) {
        return { errors: { body: ["Write something, or add a photo or a link."] }, values };
    }

    await createPost(user.id, { body: parsed.data.body, imageFileId, linkUrl: parsed.data.linkUrl, repostOf });
    if (repostOf) {
        const original = (await findPostRow(repostOf))!;
        await notifyUser(original.author_id, { type: "repost", actorId: user.id, entityType: "post", entityId: repostOf });
    }
    const link = parsed.data.linkUrl || firstUrl(parsed.data.body ?? "");
    if (link) void refreshLinkPreview(link, { notify: user.id }).catch(() => {});
    refresh();
    return { ok: true, message: repostOf ? "Reposted." : "Posted." };
}

export const deletePostAction = async (postId: number, _state: FormState): Promise<FormState> => {
    const user = await signedIn();
    const row = await findPostRow(postId);
    if (!row) return GONE;
    if (row.author_id !== user.id && user.role !== "admin") return { message: "You can only delete your own posts." };
    await deleteUpload(await deletePost(postId));
    refresh();
    return { ok: true, message: "Post deleted." };
}

export const reactAction = async (postId: number, type: ReactionType, _state: FormState): Promise<FormState> => {
    const user = await signedIn();
    if (user.status !== "active") return NOT_VERIFIED;
    if (!REACTION_TYPES.includes(type)) return { message: "Unknown reaction." };
    const post = await visiblePost(postId);
    if (!post) return GONE;

    const current = await getReaction(postId, user.id);
    await setReaction(postId, user.id, current === type ? null : type);
    if (!current) await notifyUser(post.author_id, { type: "reaction", actorId: user.id, entityType: "post", entityId: postId });
    refresh();
    return { ok: true };
}

export const addCommentAction = async (postId: number, _state: FormState, formData: FormData): Promise<FormState> => {
    const user = await signedIn();
    if (user.status !== "active") return NOT_VERIFIED;
    const parsed = commentSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(formData) };
    const post = await visiblePost(postId);
    if (!post) return GONE;

    await addComment(postId, user.id, parsed.data.body);
    await notifyUser(post.author_id, { type: "comment", actorId: user.id, entityType: "post", entityId: postId });
    refresh();
    return { ok: true };
}

export const deleteCommentAction = async (commentId: number, _state: FormState): Promise<FormState> => {
    const user = await signedIn();
    const comment = await findComment(commentId);
    if (!comment) return { message: "This comment is no longer available." };
    if (![comment.author_id, comment.post_author_id].includes(user.id) && user.role !== "admin") {
        return { message: "You can only remove your own comments or comments on your posts." };
    }
    await deleteComment(commentId);
    refresh();
    return { ok: true, message: "Comment removed." };
}

export const reportAction = async (targetType: ReportTarget, targetId: number, _state: FormState, formData: FormData): Promise<FormState> => {
    const user = await signedIn();
    if (!["post", "comment", "job", "user", "message"].includes(targetType) || !Number.isInteger(targetId)) return { message: "This cannot be reported." };
    const parsed = reportSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(formData) };

    const result = await saveReport(user.id, targetType, targetId, parsed.data.reason, parsed.data.details);
    if (result === "duplicate") return { ok: true, message: "You already reported this. Career services will review it." };
    return { ok: true, message: "Thanks for telling us. Career services will review it." };
}
