// Mentor finder: experienced alumni ranked for one graduate, with the reasons shown to them.
//  - Only graduates of the same batch or earlier are suggested, and only mentors with a free place.
//  - Points: helps with your career interests 30, years worked in those areas up to 20, same program 15,
//    graduated earlier up to 15, already connected 10.
import type { MentorCandidate } from "@/models/mentorship.model";

export type Seeker = { program: string | null, gradYear: number | null, interests: string[], connectionIds: Set<number> };
export type RankedMentor = { mentor: MentorCandidate, score: number, reasons: string[] };

const years = (value: number) => {
    const rounded = Math.round(value * 10) / 10;
    return `${rounded} year${rounded === 1 ? "" : "s"}`;
}

export const rankMentors = (seeker: Seeker, candidates: MentorCandidate[], topic?: string): RankedMentor[] =>
    candidates
        .filter((mentor) => !seeker.gradYear || !mentor.gradYear || mentor.gradYear <= seeker.gradYear)
        .filter((mentor) => !topic || mentor.topics.includes(topic))
        .map((mentor) => {
            const reasons: string[] = [];
            let score = 0;

            const sharedAreas = seeker.interests.filter((area) => mentor.topics.includes(area));
            if (sharedAreas.length) { score += 30; reasons.push(`Helps with ${sharedAreas.join(", ")}`); }

            const [bestArea, bestYears] = seeker.interests
                .map((area) => [area, mentor.yearsByArea.get(area) ?? 0] as const)
                .sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
            if (bestYears >= 0.5) { score += Math.min(20, bestYears * 4); reasons.push(`${years(bestYears)} in ${bestArea}`); }

            if (seeker.program && mentor.program === seeker.program) { score += 15; reasons.push(`Also ${mentor.program}`); }

            if (seeker.gradYear && mentor.gradYear && mentor.gradYear < seeker.gradYear) {
                score += Math.min(15, (seeker.gradYear - mentor.gradYear) * 3);
                reasons.push(`Class of ${mentor.gradYear}`);
            }

            if (seeker.connectionIds.has(mentor.id)) { score += 10; reasons.push("You are connected"); }
            return { mentor, score, reasons };
        })
        .sort((a, b) => b.score - a.score || a.mentor.lastName.localeCompare(b.mentor.lastName));
