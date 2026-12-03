import { getCommentsByPostId } from "@/models/comment.model";
import { getPostOwnerId } from "@/models/post.model";
import { NextRequest, NextResponse } from "next/server";

// fetch all comments
export const GET = async (req:NextRequest, {params}:{params:{postId:string}}) => {
    try {
        const postId = Number(params.postId);
        if(!getPostOwnerId(postId)) return NextResponse.json({error:"Post not found."});

        const comments = getCommentsByPostId(postId);
        return NextResponse.json(comments);
    } catch (error) {
        return NextResponse.json({error:'an error occurred.'});
    }
}
