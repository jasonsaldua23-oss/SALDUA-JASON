import type { Role } from "@/lib/constants";
import type { IFullProfile } from "@/models/profile.model";

export type StrengthItem = { key: string, label: string, done: boolean };

// What makes a profile useful: for alumni, the parts job matching reads; for employers, what applicants look at.
export const profileStrength = (role: Role, profile: IFullProfile) => {
    const items: StrengthItem[] = role === "employer"
        ? [
            { key: "photo", label: "Add a photo or your organization's logo", done: !!profile.photoFileId },
            { key: "headline", label: "Write a headline", done: !!profile.headline },
            { key: "about", label: "Describe your organization", done: !!(profile.about || profile.employer?.about) },
        ]
        : [
            { key: "photo", label: "Add a profile photo", done: !!profile.photoFileId },
            { key: "headline", label: "Write a headline", done: !!profile.headline },
            { key: "about", label: "Write a short About summary", done: !!profile.about },
            { key: "experience", label: "Add your work history, including OJT (or say you have none yet)", done: profile.experience.length > 0 || profile.noExperience },
            { key: "skills", label: "Add at least 3 skills with your level", done: profile.skills.length >= 3 },
            { key: "certifications", label: "Add certificates or licences (or say you have none yet)", done: profile.certifications.length > 0 || profile.noCertifications },
            { key: "preferences", label: "Choose your career interests and preferred locations", done: profile.preferences.careerAreas.length > 0 && profile.preferences.regions.length > 0 },
        ];
    const done = items.filter((item) => item.done).length;
    return { percent: Math.round((done / items.length) * 100), items };
}
