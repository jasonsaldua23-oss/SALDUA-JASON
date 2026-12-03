import { getPostOwnerId, unlikePost } from "@/models/post.model";
import { NextRequest, NextResponse } from "next/server";

// post likes
export const POST = async (req:NextRequest, {params}:{params:{postId:string}}) => {
    try {
        const postId = Number(params.postId);
        const userId = await req.json();
        if(!getPostOwnerId(postId)) return NextResponse.json({error:'Post not found.'});
        unlikePost(postId, userId);
        return NextResponse.json({message:"Post disliked successfully."});
    } catch (error:any) {
        return NextResponse.json({error:'An error occurred.'});
    }
}
