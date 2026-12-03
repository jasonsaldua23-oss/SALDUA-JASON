import React from 'react'
import Post from './Post'
import { IPost } from '@/models/post.model'

const Posts = ({ posts }: { posts: IPost[] }) => {
  
  return (
    <div>
      {
        posts?.map((post) => {
          return (
            <Post key={post.id} post={post} />
          )
        })
      }
    </div>
  )
}

export default Posts