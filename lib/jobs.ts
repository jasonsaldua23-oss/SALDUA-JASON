// Job matching for people and pages: scores, recommendations, application snapshots and match alerts.
import { compareMatches, scoreMatch, type MatchResult } from "@/lib/matching";
import { DEFAULT_SEARCH_REC_LIMIT, recommendFromSearches, type SearchCandidateJob, type SearchRecommendation } from "@/lib/search-recommendations";
import { notifyUser } from "@/lib/notify";
import { listCertifications } from "@/models/certification.model";
import { evidenceByCertification } from "@/models/evidence.model";
import { listExperience } from "@/models/experience.model";
import { listActiveApplicantIds, listOpenToWorkAlumni } from "@/models/hiring.model";
import {
    getJob, listActiveAlumniIds, listOpenJobs, loadCandidate, loadCandidates, loadMatchWeights, requirementsOf, type ApplicationSnapshot, type IJob, type JobFilters,
} from "@/models/job.model";
import { listRecentJobSearches } from "@/models/jobSearch.model";
import { getAlumniDetails, getProfileBasics } from "@/models/profile.model";
import { listUserSkills } from "@/models/skill.model";
import type { IUser } from "@/models/user.model";

export const STRONG_MATCH = 70;

export const matchFor = async (userId: number, job: IJob) => {
    const [candidate, weights] = await Promise.all([loadCandidate(userId), loadMatchWeights()]);
    return scoreMatch(candidate, requirementsOf(job), weights);
}

export const rankedJobsFor = async (userId: number, filters: JobFilters = {}) => {
    const [candidate, weights, open] = await Promise.all([loadCandidate(userId), loadMatchWeights(), listOpenJobs(filters)]);
    return open
        .map((job) => ({ job, title: job.title, match: scoreMatch(candidate, requirementsOf(job), weights) }))
        .sort(compareMatches);
}

export const searchBasedJobsFor = async (
    userId: number,
    ranked: readonly SearchCandidateJob[],
    skillNames: ReadonlyMap<number, string>,
    limit = DEFAULT_SEARCH_REC_LIMIT,
): Promise<SearchRecommendation[]> => {
    const searches = await listRecentJobSearches(userId);
    return recommendFromSearches(ranked, searches, { viewerId: userId, skillNames, limit });
}

export const buildSnapshot = async (user: IUser, match: MatchResult): Promise<ApplicationSnapshot> => {
    const [basics, alumni, checked, experience, skills, certifications] = await Promise.all([
        getProfileBasics(user.id),
        getAlumniDetails(user.id),
        evidenceByCertification(user.id),
        listExperience(user.id),
        listUserSkills(user.id),
        listCertifications(user.id),
    ]);
    return {
        name: `${user.firstName} ${user.lastName}`, email: user.email, headline: basics.headline, location: basics.location, slug: user.slug,
        school: alumni?.school || undefined, program: alumni?.program ?? null, gradYear: alumni?.gradYear ?? null,
        experience: experience.map(({ title, company, careerArea, startMonth, endMonth }) => ({ title, company, careerArea, startMonth, endMonth })),
        skills: skills.map(({ name, level }) => ({ name, level })),
        certifications: certifications.map(({ id, name, issuer }) => ({ name, issuer, checked: checked.get(id)?.status === "approved" })),
        match: {
            score: match.score, upTo: match.upTo, summary: match.summary, missingRequired: match.missingRequired,
            parts: match.parts.map(({ label, points, earned }) => ({ label, points, earned })),
        },
    };
}

export const notifyStrongMatches = async (jobId: number) => {
    const job = await getJob(jobId);
    if (!job) return 0;
    const [weights, alumniIds] = await Promise.all([loadMatchWeights(), listActiveAlumniIds()]);
    const targets = alumniIds.filter((alumniId) => alumniId !== job.posterId);
    const candidates = await loadCandidates(targets);
    const requirements = requirementsOf(job);
    let notified = 0;
    for (const alumniId of targets) {
        const candidate = candidates.get(alumniId);
        if (!candidate) continue;
        const match = scoreMatch(candidate, requirements, weights);
        if (match.score >= STRONG_MATCH && match.missingRequired.length === 0) {
            await notifyUser(alumniId, { type: "job_match", entityType: "job", entityId: job.id, data: { title: job.title, score: match.score } });
            notified++;
        }
    }
    return notified;
}

export const rankCandidatesFor = async (job: IJob, limit = 30) => {
    const [weights, applied, openAlumni] = await Promise.all([loadMatchWeights(), listActiveApplicantIds(job.id), listOpenToWorkAlumni()]);
    const requirements = requirementsOf(job);
    const eligible = openAlumni.filter((person) => person.id !== job.posterId && !applied.has(person.id));
    const candidates = await loadCandidates(eligible.map((person) => person.id));
    const scored = eligible.map((person) => ({
        person,
        title: `${person.lastName} ${person.firstName}`,
        match: scoreMatch(candidates.get(person.id)!, requirements, weights),
    }));
    return scored.sort(compareMatches).slice(0, limit);
}
