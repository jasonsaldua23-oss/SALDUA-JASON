import { getLikes, getPostOwnerId, likePost } from "@/models/post.model";
import { NextRequest, NextResponse } from "next/server";

// get likes
export const GET = async (req:NextRequest, {params}:{params:{postId:string}}) => {
    try {
        const postId = Number(params.postId);
        if(!getPostOwnerId(postId)) return NextResponse.json({error:'Post not found.'});
        return NextResponse.json(getLikes(postId));
    } catch (error:any) {
        return NextResponse.json({error:'An error occurred.'});
    }
}
// post likes
export const POST = async (req:NextRequest, {params}:{params:{postId:string}}) => {
    try {
        const postId = Number(params.postId);
        const userId = await req.json();
        if(!getPostOwnerId(postId)) return NextResponse.json({error:'Post not found.'});
        likePost(postId, userId);
        return NextResponse.json({message:"Post liked successfully."});
    } catch (error:any) {
        return NextResponse.json({error:'An error occurred.'});
    }
}
