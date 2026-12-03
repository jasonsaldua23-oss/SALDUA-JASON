import { all, pluck } from "@/lib/db";
import { containsPattern } from "@/lib/sql";
import { PERSON_COLUMNS, type IPersonCard } from "./connection.model";

export type PersonResult = IPersonCard & { orgName: string | null };

// active members whose name, headline, skills or organization contain the words; names first.
// Staff accounts (faculty, research reviewers) are not part of the community and never appear.
export const searchPeople = (q: string, limit = 20) => {
    const pattern = containsPattern(q);
    return all<PersonResult>(`
        SELECT ${PERSON_COLUMNS}, ep.org_name AS "orgName",
               ((u.first_name || ' ' || u.last_name) ILIKE $1 ESCAPE '\\') AS "byName"
        FROM users u
        LEFT JOIN profiles pr ON pr.user_id = u.id
        LEFT JOIN employer_profiles ep ON ep.user_id = u.id
        WHERE u.status = 'active' AND u.role IN ('alumni', 'employer', 'admin') AND (
            (u.first_name || ' ' || u.last_name) ILIKE $1 ESCAPE '\\'
            OR pr.headline ILIKE $1 ESCAPE '\\'
            OR ep.org_name ILIKE $1 ESCAPE '\\'
            OR EXISTS (SELECT 1 FROM user_skills us JOIN skills s ON s.id = us.skill_id WHERE us.user_id = u.id AND s.name ILIKE $1 ESCAPE '\\')
        )
        ORDER BY "byName" DESC, u.last_name, u.first_name
        LIMIT $2
    `, [pattern, limit]);
}

// visible posts whose text contains the words, newest first
export const searchPostIds = (q: string, limit = 20) =>
    pluck<number>(`
        SELECT p.id FROM posts p JOIN users u ON u.id = p.author_id
        WHERE p.hidden_at IS NULL AND u.status = 'active' AND p.body ILIKE $1 ESCAPE '\\'
        ORDER BY p.created_at DESC LIMIT $2
    `, [containsPattern(q), limit]);
