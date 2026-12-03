import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAccount } from "@/lib/auth/service";
import { run, scalar } from "@/lib/db";
import { readUpload, saveImageUpload } from "@/lib/files";
import { collectMyData, deleteAccount } from "@/lib/my-data";
import { createConversation, sendMessage } from "@/models/message.model";
import { createPost } from "@/models/post.model";
import { saveGraduateDetails } from "@/models/profile.model";
import { findUserById } from "@/models/user.model";
import { GOOD_PASSWORD, makeAlumni, uniqueEmail } from "./helpers";

const PNG = Buffer.from("89504e470d0a1a0a0000000d4948445200000001000000010806000000", "hex");
let uploads: string;
beforeAll(() => {
    uploads = fs.mkdtempSync(path.join(os.tmpdir(), "skillbridge-mydata-"));
    process.env.UPLOAD_DIR = uploads;
});
afterAll(() => fs.rmSync(uploads, { recursive: true, force: true }));

describe("your data", () => {
    it("can be downloaded: account, decrypted details, posts and conversations, but no password or token hashes", async () => {
        const me = await makeAlumni({ firstName: "Export" }), friend = await makeAlumni({ firstName: "Friend" });
        await saveGraduateDetails(me, {
            birthDate: "2001-05-14", mobile: "+639171234567", location: "Malolos, Bulacan", employmentStatus: "Seeking employment",
            jobTitle: "", employerName: "", careerGoal: "Staff nurse",
        });
        await createPost(me, { body: "Hello, graduates!", imageFileId: null, linkUrl: "", repostOf: null });
        const conversation = await createConversation(me, friend);
        await sendMessage(conversation, friend, "Congrats on graduating!");

        const data = await collectMyData((await findUserById(me))!);
        expect(data.account.firstName).toBe("Export");
        expect(data.personalDetails).toMatchObject({ birthDate: "2001-05-14", mobile: "+639171234567" });
        expect(data.posts.map((p) => p.body)).toEqual(["Hello, graduates!"]);
        expect(data.conversations).toEqual([expect.objectContaining({ body: "Congrats on graduating!", fromYou: 0 })]);
        const text = JSON.stringify(data);
        expect(text).not.toMatch(/password_hash|\$2[aby]\$/);
        expect(text).not.toContain("token_hash");
        expect(text).not.toContain("enc:v1:");   // nothing still encrypted
    });

    it("needs the right password to delete an account, then removes it, its files and what belongs to it", async () => {
        const me = await makeAlumni();
        const upload = await saveImageUpload(new File([new Uint8Array(PNG)], "me.png"), me, "photo");
        if (!upload.ok) throw new Error(upload.error);
        await createPost(me, { body: "Bye", imageFileId: null, linkUrl: "", repostOf: null });
        const user = (await findUserById(me))!;

        expect(await deleteAccount(user, "wrong password 1", null)).toBe("wrong_password");
        expect(await scalar<number>("SELECT COUNT(*) FROM login_attempts WHERE email = $1 AND success = 0", [user.email])).toBe(1);

        expect(await deleteAccount(user, GOOD_PASSWORD, null)).toBe("deleted");
        expect(await findUserById(me)).toBeUndefined();
        expect(await scalar<number>("SELECT COUNT(*) FROM posts WHERE author_id = $1", [me])).toBe(0);
        expect(await readUpload(upload.id)).toBeUndefined();
        expect(fs.readdirSync(uploads).some((name) => name.startsWith(upload.id))).toBe(false);
        // the security record stays
        expect(await scalar<number>("SELECT COUNT(*) FROM audit_log WHERE action = 'account_deleted' AND actor_id = $1", [me])).toBe(1);
    });

    it("keeps the last career services account", async () => {
        await run("UPDATE users SET status = 'suspended' WHERE role = 'admin'");
        const admin = (await findUserById(await createAccount({
            role: "admin", firstName: "Only", lastName: "Admin", email: uniqueEmail("admin"), password: GOOD_PASSWORD, status: "active", emailVerified: true,
        })))!;
        expect(await deleteAccount(admin, GOOD_PASSWORD, null)).toBe("last_admin");
        expect(await findUserById(admin.id)).toBeDefined();
    });
});
