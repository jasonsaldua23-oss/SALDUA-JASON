import { all, one, run } from "@/lib/db";
import type { SkillLevel } from "@/lib/constants";

export interface ISkill {
    id: number,
    name: string,
    category: string,
}

export interface IUserSkill extends ISkill {
    level: SkillLevel,
}

// the skills members can choose from, grouped later by category
export const listCatalogueSkills = () =>
    all<ISkill>("SELECT id, name, category FROM skills WHERE active = 1 ORDER BY category, name");

export const findActiveSkill = (id: number) =>
    one<ISkill>("SELECT id, name, category FROM skills WHERE id = $1 AND active = 1", [id]);

// strongest first, then by name
export const listUserSkills = (userId: number) =>
    all<IUserSkill>(`
        SELECT s.id, s.name, s.category, us.level FROM user_skills us
        JOIN skills s ON s.id = us.skill_id
        WHERE us.user_id = $1
        ORDER BY us.level DESC, s.name
    `, [userId]);

// adds the skill, or changes its level if already listed
export const setUserSkill = async (userId: number, skillId: number, level: SkillLevel) => {
    await run(`
        INSERT INTO user_skills (user_id, skill_id, level) VALUES ($1, $2, $3)
        ON CONFLICT(user_id, skill_id) DO UPDATE SET level = excluded.level
    `, [userId, skillId, level]);
}

export const removeUserSkill = async (userId: number, skillId: number) =>
    (await run("DELETE FROM user_skills WHERE user_id = $1 AND skill_id = $2", [userId, skillId])).changes > 0;
