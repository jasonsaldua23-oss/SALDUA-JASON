// Who may start a conversation with whom.
import { one } from "@/lib/db";
import { isCommunityRole } from "@/lib/constants";
import { connectionState } from "@/models/connection.model";
import type { IUser } from "@/models/user.model";

const appliedToTheirJob = async (a: number, b: number) => !!(await one(`
    SELECT 1 FROM applications ap JOIN jobs j ON j.id = ap.job_id
    WHERE ap.withdrawn_at IS NULL AND ((j.poster_id = $1 AND ap.applicant_id = $2) OR (j.poster_id = $2 AND ap.applicant_id = $1))
`, [a, b]));

const inMentorship = async (a: number, b: number) => !!(await one(`
    SELECT 1 FROM mentorships WHERE status IN ('accepted', 'ended')
      AND ((mentor_id = $1 AND mentee_id = $2) OR (mentor_id = $2 AND mentee_id = $1))
`, [a, b]));

export const canMessage = async (sender: IUser, recipient: IUser) => {
    if (sender.id === recipient.id) return false;
    if (sender.status !== "active" || recipient.status !== "active") return false;
    if (!isCommunityRole(sender.role) || !isCommunityRole(recipient.role)) return false;
    if (sender.role === "admin" || recipient.role === "admin") return true;
    if ((await connectionState(sender.id, recipient.id)).state === "connected") return true;
    return (await appliedToTheirJob(sender.id, recipient.id)) || (await inMentorship(sender.id, recipient.id));
}
