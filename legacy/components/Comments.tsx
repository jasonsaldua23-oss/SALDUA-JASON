import { IPost } from '@/models/post.model'
import React from 'react'
import Comment from './Comment' 
const Comments = ({post}:{post:IPost}) => {
  return (
    <div> 
        {
            post?.comments?.map((comment)=>{
                return (
                    <Comment key={comment.id} comment={comment}/>
                )
            })
        } 
    </div>
  )
}

export default Comments