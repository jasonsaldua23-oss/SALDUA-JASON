"use server"

import { createPost, deletePost, getAllPosts as getAllPostsFromDb, getPostOwnerId } from "@/models/post.model";
import { IUser } from "@/models/user.model";
import { currentUser } from "@clerk/nextjs/server"
import { v2 as cloudinary } from 'cloudinary';
import { revalidatePath } from "next/cache";
import { createComment } from "@/models/comment.model";

cloudinary.config({
    cloud_name: process.env.CLOUD_NAME,
    api_key: process.env.API_KEY,
    api_secret: process.env.API_SECRET
});

// creating post using server actions
export const createPostAction = async (inputText: string, selectedFile: string) => {
    const user = await currentUser();
    if (!user) throw new Error('User not athenticated');
    if (!inputText) throw new Error('Input field is required');

    const image = selectedFile;


    const userDatabase: IUser = {
        firstName: user.firstName || "Patel",
        lastName: user.lastName || "Mern Stack",
        userId: user.id,
        profilePhoto: user.imageUrl
    }
    let uploadResponse;
    try {
        if (image) {
            //1. create post with image
            uploadResponse = await cloudinary.uploader.upload(image);
            createPost(inputText, userDatabase, uploadResponse?.secure_url); // yha pr image url ayega from cloudinary
        } else {
            //2. create post with text only
            createPost(inputText, userDatabase);
        }
        revalidatePath("/");
    } catch (error: any) {
        throw new Error(error);
    }
}
// get all post using server actions
export const getAllPosts = async () => {
    try {
        return getAllPostsFromDb();
    } catch (error) {
        console.log(error);
    }
}

// delete post by id
export const deletePostAction = async (postId: number) => {
    const user = await currentUser();
    if (!user) throw new Error('User not authenticated.');
    const ownerId = getPostOwnerId(postId);
    if (!ownerId) throw new Error('Post not found.');

    // keval apni hi post delete kr payega.
    if (ownerId !== user.id) {
        throw new Error('You are not an owner of this Post.');
    }
    try {
        deletePost(postId);
        revalidatePath("/");
    } catch (error: any) {
        throw new Error('An error occurred', error);
    }
}

export const createCommentAction = async (postId: number, formData: FormData) => {
    try {
        const user = await currentUser();
        if (!user) throw new Error("User not authenticated");
        const inputText = formData.get('inputText') as string;
        if (!inputText) throw new Error("Field is required");
        if (!postId) throw new Error("Post id required");

        const userDatabase: IUser = {
            firstName: user.firstName || "Patel",
            lastName: user.lastName || "Mern Stack",
            userId: user.id,
            profilePhoto: user.imageUrl
        }
        if (!getPostOwnerId(postId)) throw new Error('Post not found');

        createComment(postId, inputText, userDatabase);

        revalidatePath("/");
    } catch (error) {
        throw new Error('An error occurred')
    }
}