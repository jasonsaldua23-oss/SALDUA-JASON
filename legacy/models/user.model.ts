import getDb from "@/lib/db";
export interface IUser{
    firstName:string,
    lastName:string,
    userId:string,
    profilePhoto?:string,
    bio?:string
}

// insert the user, or refresh their name/photo from Clerk if they already exist
export const upsertUser = (user:IUser) => {
    getDb().prepare(`
        INSERT INTO users (user_id, first_name, last_name, profile_photo)
        VALUES (@userId, @firstName, @lastName, @profilePhoto)
        ON CONFLICT(user_id) DO UPDATE SET
            first_name = excluded.first_name,
            last_name = excluded.last_name,
            profile_photo = excluded.profile_photo,
            updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    `).run({ ...user, profilePhoto: user.profilePhoto ?? "" });
}
