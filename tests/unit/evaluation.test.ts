import { beforeAll, describe, expect, it } from "vitest";
import { seedCatalogue } from "@/lib/catalogue";
import { scalar } from "@/lib/db";
import {
    baselineScore, evaluationResults, rankByBaseline, requirementText, shuffle, understandingQuestions, understandingRate, type CaseForResults, type Rating,
} from "@/lib/evaluation";
import { matchFor } from "@/lib/jobs";
import { scoreMatch, type CandidateProfile, type JobRequirements } from "@/lib/matching";
import { cohensKappa, pairedTest, tCritical95, tTestP } from "@/lib/stats";
import {
    countCompletedEvaluations, createCases, getCaseForReview, getFeedback, hasResearchConsent, listCasesForReviewer, listCheckAnswers, listEligibleGraduates,
    loadResultsData, saveFeedback, saveReviewerRatings, saveUnderstandingCheck, setResearchConsent, setWeightsFrozen, weightsFrozenAt,
} from "@/models/evaluation.model";
import { createJob, getJob, type JobInput } from "@/models/job.model";
import { saveCareerPreferences, setNoneYet, updateAbout, updateIntro } from "@/models/profile.model";
import { setUserSkill } from "@/models/skill.model";
import { makeAlumni } from "./helpers";

const candidate = (over: Partial<CandidateProfile> = {}): CandidateProfile => ({
    skills: new Map(), credentials: new Set(), credentialsKnown: false, experienceKnown: false, yearsByArea: new Map(), interests: [], regions: [], ...over,
});
const requirements = (over: Partial<JobRequirements> = {}): JobRequirements => ({
    careerArea: "Healthcare & Nursing", region: "Bulacan", minYears: 0, skills: [], credentials: [], ...over,
});

describe("statistics", () => {
    it("matches published t-distribution values", () => {
        expect(tTestP(2, 10)).toBeCloseTo(0.0734, 3);
        expect(tTestP(0, 7)).toBeCloseTo(1, 6);
        expect(tCritical95(10)).toBeCloseTo(2.228, 3);
        expect(tCritical95(1)).toBeCloseTo(12.706, 2);
        expect(tCritical95(30)).toBeCloseTo(2.042, 3);
    });

    it("runs a paired t-test with a 95% confidence interval", () => {
        const result = pairedTest([0.2, 0.4, 0, 0.2, 0.2]);
        expect(result.mean).toBeCloseTo(0.2, 10);
        expect(result.sd).toBeCloseTo(Math.sqrt(0.02), 10);
        expect(result.t).toBeCloseTo(3.1623, 3);
        expect(result.p).toBeCloseTo(0.0341, 3);
        expect(result.ci![0]).toBeCloseTo(0.0244, 3);
        expect(result.ci![1]).toBeCloseTo(0.3756, 3);
        expect(pairedTest([0.4])).toMatchObject({ n: 1, mean: 0.4, p: null });
        expect(pairedTest([0.2, 0.2, 0.2])).toMatchObject({ sd: 0, p: 0, ci: [0.2, 0.2] });
    });

    it("measures reviewer agreement beyond chance", () => {
        expect(cohensKappa([[1, 1], [1, 1], [0, 0], [1, 0]])).toBeCloseTo(0.5, 10);
        expect(cohensKappa([[1, 1], [0, 0]])).toBe(1);
        expect(cohensKappa([])).toBeNull();
    });
});

describe("the baseline", () => {
    it("is the share of the job's skills held at any level, plus 0.5 for a career interest", () => {
        const job = requirements({ skills: [
            { skillId: 1, name: "A", level: 3, essential: true }, { skillId: 2, name: "B", level: 2, essential: true },
            { skillId: 3, name: "C", level: 1, essential: false }, { skillId: 4, name: "D", level: 1, essential: false },
        ] });
        const person = candidate({ skills: new Map([[1, 1], [3, 2]]), interests: ["Healthcare & Nursing"] });
        expect(baselineScore(person, job)).toBe(1);   // 2 of 4 skills (levels ignored) + 0.5
        expect(baselineScore(candidate(), requirements())).toBe(0);

        const ranked = rankByBaseline(person, [
            { id: 1, title: "Clerk", requirements: requirements({ careerArea: "Business & Management", skills: job.skills }) },
            { id: 2, title: "Nurse", requirements: job },
            { id: 3, title: "Aide", requirements: requirements({ careerArea: "Business & Management" }) },
        ]);
        expect(ranked.map((j) => j.id)).toEqual([2, 1, 3]);
    });

    it("describes a job's requirements in plain words for reviewers", () => {
        expect(requirementText(requirements({
            minYears: 2,
            skills: [{ skillId: 1, name: "Patient assessment", level: 2, essential: true }, { skillId: 2, name: "Phlebotomy", level: 1, essential: false }],
            credentials: [{ credentialId: 1, name: "PRC Nurse License", mandatory: true }],
        }))).toBe("Essential skills: Patient assessment (Working). Preferred skills: Phlebotomy. Credentials: PRC Nurse License [required]. Experience: 2+ year(s) in Healthcare & Nursing.");
    });

    it("shuffles without losing or repeating anything", () => {
        let n = 0;
        const fixed = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
        const out = shuffle([1, 2, 3, 4, 5, 6], fixed);
        expect([...out].sort()).toEqual([1, 2, 3, 4, 5, 6]);
    });
});

describe("understanding checks", () => {
    const job = requirements({
        minYears: 1,
        skills: [{ skillId: 1, name: "Held", level: 1, essential: true }, { skillId: 2, name: "Missing", level: 2, essential: true }],
        credentials: [{ credentialId: 9, name: "Licence", mandatory: true }],
    });
    const match = scoreMatch(candidate({ skills: new Map([[1, 2]]) }), job);

    it("asks about up to three requirements, mixing met, not met and unknown, never preferences", () => {
        const questions = understandingQuestions(match, "7:42");
        expect(questions).toHaveLength(3);
        expect(new Set(questions.map((q) => q.actual))).toEqual(new Set(["met", "unmet", "unknown"]));
        expect(questions.some((q) => q.key.startsWith("preference"))).toBe(false);
    });

    it("asks the same questions each time for the same person and job", () => {
        expect(understandingQuestions(match, "7:42")).toEqual(understandingQuestions(match, "7:42"));
    });

    it("counts a graduate as reading correctly only when every answer of their first check is right", () => {
        const rate = understandingRate([
            { userId: 1, jobId: 10, correct: 1 }, { userId: 1, jobId: 10, correct: 1 }, { userId: 1, jobId: 11, correct: 0 },   // first check all right
            { userId: 2, jobId: 10, correct: 1 }, { userId: 2, jobId: 10, correct: 0 },                                         // one wrong
        ]);
        expect(rate).toMatchObject({ people: 2, right: 1, rate: 0.5, answers: 5 });
        expect(rate.itemRate).toBeCloseTo(0.6, 10);
    });
});

describe("evaluation results", () => {
    const rate = (caseId: number, reviewerId: number, relevant: Record<number, 0 | 1>): Rating[] =>
        Object.entries(relevant).map(([jobId, value]) => ({ caseId, reviewerId, jobId: Number(jobId), relevant: value }));

    it("works out precision@5 from complete ratings only, apart for cases with few accessible jobs, and leaves out withdrawn cases", () => {
        const cases: CaseForResults[] = [
            { id: 1, alumniId: 11, skillbridge: [1, 2, 3, 4, 5], baseline: [3, 4, 5, 6, 7], poolSize: 7, accessible: 9 },
            { id: 2, alumniId: 12, skillbridge: [1, 2, 3, 4, 5], baseline: [1, 2, 3, 4, 6], poolSize: 6, accessible: 3 },
            { id: 3, alumniId: 13, skillbridge: [1, 2, 3, 4, 5], baseline: [1, 2, 3, 4, 5], poolSize: 5, accessible: 9 },
        ];
        const ratings = [
            ...rate(1, 100, { 1: 1, 2: 1, 3: 1, 4: 1, 5: 0, 6: 0, 7: 0 }),        // complete
            ...rate(1, 101, { 1: 1, 2: 1, 3: 0, 4: 1, 5: 0, 6: 0, 7: 1 }),        // complete
            ...rate(1, 102, { 1: 0, 2: 0 }),                                       // incomplete: ignored
            ...rate(2, 100, { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 0 }),
            ...rate(3, 100, { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 }),                    // withdrawn below
        ];
        const results = evaluationResults(cases, ratings, new Set([3]));
        expect(results.n).toBe(1);
        // job relevance is the mean of the two complete reviewers: 1, 1, 0.5, 1, 0, 0, 0.5
        expect(results.skillbridge).toBeCloseTo((1 + 1 + 0.5 + 1 + 0) / 5, 10);
        expect(results.baseline).toBeCloseTo((0.5 + 1 + 0 + 0 + 0.5) / 5, 10);
        expect(results.rows[0]).toMatchObject({ code: "G-0011", reviewers: 2 });
        expect(results.twoReviewers).toBe(1);
        // the two reviewers agree on 5 of 7 jobs
        expect(results.kappa).toBeCloseTo(cohensKappa([[1, 1], [1, 1], [1, 0], [1, 1], [0, 0], [0, 0], [0, 1]])!, 10);
        expect(results.few.n).toBe(1);
        expect(results.few.rows[0]).toMatchObject({ caseId: 2, skillbridge: 1, baseline: 0.8 });
    });
});

describe("taking part, cases and ratings", () => {
    const skill = async (name: string) => (await scalar<number>("SELECT id FROM skills WHERE name = $1", [name]))!;
    const job = (title: string, skills: JobInput["skills"]): JobInput => ({
        orgName: "Bulacan Riverside Hospital", title, description: "Care for patients on the medical ward, day and night shifts.",
        careerArea: "Healthcare & Nursing", region: "Bulacan", location: "Malolos, Bulacan", workMode: "onsite", jobType: "full_time",
        minYears: 0, salary: "", closesOn: null, skills, credentials: [],
    });
    const graduate = async (name: string, consent: boolean) => {
        const id = await makeAlumni({ firstName: name, program: "BS Nursing" });
        await updateIntro(id, { firstName: name, lastName: "Alumna", headline: "Staff nurse", location: "Malolos, Bulacan" });
        await updateAbout(id, "Registered nurse with ward experience.");
        await setNoneYet(id, "experience", true);
        await setNoneYet(id, "certifications", true);
        await saveCareerPreferences(id, ["Healthcare & Nursing"], ["Bulacan"]);
        for (const sName of ["Patient assessment", "Basic life support", "Medication administration"]) await setUserSkill(id, await skill(sName), 2);
        if (consent) await setResearchConsent(id, true);
        return id;
    };

    beforeAll(async () => { await seedCatalogue(); });

    it("records consent, one check per job and one questionnaire", async () => {
        const me = await graduate("Consent", false);
        expect(await hasResearchConsent(me)).toBe(false);
        expect(await setResearchConsent(me, true)).toBe(true);
        expect(await setResearchConsent(me, true)).toBe(false);   // already taking part

        const answers = [{ key: "skill:1", label: "A", answer: "met" as const, actual: "met" as const }, { key: "skill:2", label: "B", answer: "unmet" as const, actual: "unknown" as const }];
        expect(await saveUnderstandingCheck(me, 501, answers)).toBe(true);
        expect(await saveUnderstandingCheck(me, 501, answers)).toBe(false);
        expect((await listCheckAnswers(me, 501)).map((a) => a.correct)).toEqual([true, false]);

        const before = await countCompletedEvaluations();
        expect(await saveFeedback(me, { q1: 4, q2: 3, q3: 3, q4: 2, q5: 4, q6: 3, comment: "" })).toBe(true);
        expect(await saveFeedback(me, { q1: 1, q2: 1, q3: 1, q4: 1, q5: 1, q6: 1, comment: "" })).toBe(false);
        expect(await getFeedback(me)).toMatchObject({ q1: 4, q4: 2 });
        expect(await countCompletedEvaluations()).toBe(before + 1);
    });

    it("makes blinded cases only with frozen weights, and hides them once a graduate withdraws", async () => {
        const poster = await makeAlumni();
        const patientCare = [{ skillId: await skill("Patient assessment"), level: 2 as const, essential: true }];
        const jobs = await Promise.all(
            ["Staff Nurse", "Ward Nurse", "Clinic Nurse", "Home Care Nurse", "Triage Nurse", "School Nurse"]
                .map((title) => createJob(poster, job(`${title} ${Date.now()}`, patientCare))),
        );
        const taking = await graduate("Taking", true), notTaking = await graduate("Declined", false);
        expect(await listEligibleGraduates()).toContain(taking);
        expect(await listEligibleGraduates()).not.toContain(notTaking);

        await setWeightsFrozen(false);
        expect((await createCases(1)).reason).toMatch(/Freeze the match weights/);
        await setWeightsFrozen(true);
        expect(await weightsFrozenAt()).not.toBeNull();
        const result = await createCases(1, () => 0.42);
        expect(result.reason).toBeNull();
        expect(result.created).toBeGreaterThanOrEqual(1);
        expect((await createCases(1)).created).toBe(0);   // one case per graduate

        const { cases } = await loadResultsData();
        const mine = cases.find((c) => c.alumniId === taking)!;
        expect(mine.skillbridge).toHaveLength(5);
        expect(mine.baseline).toHaveLength(5);
        const review = (await getCaseForReview(mine.id))!;
        expect(review.pool.length).toBe(new Set([...mine.skillbridge, ...mine.baseline]).size);
        // reviewers never see who it is
        const shown = JSON.stringify(review);
        expect(shown).not.toContain("Taking");
        expect(shown).not.toContain("@test.example");
        expect(review.profile.program).toBe("BS Nursing");
        expect(jobs.length).toBe(6);
        expect((await matchFor(taking, (await getJob(jobs[0]))!)).score).toBeGreaterThan(0);

        const reviewer = await makeAlumni();
        await saveReviewerRatings(mine.id, reviewer, new Map(review.pool.map((p) => [p.jobId, 1 as const])));
        expect((await listCasesForReviewer(reviewer)).find((c) => c.id === mine.id)).toMatchObject({ rated: review.pool.length });

        await setResearchConsent(taking, false);
        expect(await getCaseForReview(mine.id)).toBeUndefined();
        expect((await listCasesForReviewer(reviewer)).some((c) => c.id === mine.id)).toBe(false);
        expect((await loadResultsData()).withdrawn.has(mine.id)).toBe(true);
        await setWeightsFrozen(false);
    });
});
