import { smtpConfigured } from "@/lib/mail";
import type { IUser } from "@/models/user.model";

// Who may read the local inbox (/dev/mailbox):
//  - development (npm run dev): everyone, so every flow can be tried quickly
//  - running the built app without an email server: each person sees their own emails, admins see all
//    (password reset emails for signed-out people are read by an admin)
//  - with an email server: only admins, as a record of what was sent
// Someone who typed the right password and is waiting for their sign-in code (signingIn) is not signed in yet:
// without an email server they see only their own emails, whatever their role, so the code can reach them.
export const mailboxMode = (user: IUser | null, { signingIn = false } = {}): "all" | "own" | "none" => {
    if (!signingIn && user?.role === "admin" && user.status === "active") return "all";
    if (smtpConfigured()) return "none";
    if (process.env.NODE_ENV === "development") return "all";
    return user ? "own" : "none";
}

export const mailboxOpenTo = (user: IUser | null) => mailboxMode(user) !== "none";
