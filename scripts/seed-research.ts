// Demo data for the parts added on 2026-11-26: staff accounts (faculty and research reviewers), the evaluation
// (consent, understanding checks, questionnaires, frozen weights, blinded cases and ratings), proof of certificates,
// an employer invitation and event RSVPs. Safe to run twice: each part checks whether it already has data.
import { all, pluck, scalar } from "@/lib/db";
import { createAccount } from "@/lib/auth/service";
import { inviteEmployer } from "@/lib/auth/invites";
import { saveEvidenceUpload } from "@/lib/evidence";
import { understandingQuestions } from "@/lib/evaluation";
import { matchFor, rankedJobsFor } from "@/lib/jobs";
import type { MatchStatus } from "@/lib/matching";
import { listUpcomingEvents, saveEvent, setRsvp } from "@/models/campus.model";
import {
    createCases, listEligibleGraduates, loadResultsData, saveFeedback, saveReviewerRatings, saveUnderstandingCheck, setResearchConsent, setWeightsFrozen,
} from "@/models/evaluation.model";
import { reviewEvidence } from "@/models/evidence.model";
import { getJob } from "@/models/job.model";
import { findUserById, findUserRowByEmail } from "@/models/user.model";

const PASSWORD = "Skillbridge2026";
const count = async (sql: string) => (await scalar<number>(sql)) ?? 0;

// a small repeatable random source, so the demo looks the same each time it is loaded
const seeded = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

// a one-page PDF that says it is a sample (only plain ASCII text)
const samplePdf = (lines: string[]) => {
    const text = lines.map((line, i) => `BT /F1 ${i === 0 ? 20 : 12} Tf 72 ${720 - i * 30} Td (${line.replace(/[()\\]/g, "\\$&")}) Tj ET`).join("\n");
    const objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        `<< /Length ${Buffer.byteLength(text, "latin1")} >>\nstream\n${text}\nendstream`,
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ];
    let body = "%PDF-1.4\n";
    const offsets: number[] = [];
    objects.forEach((object, i) => { offsets.push(Buffer.byteLength(body, "latin1")); body += `${i + 1} 0 obj\n${object}\nendobj\n`; });
    const xref = Buffer.byteLength(body, "latin1");
    body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
    body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return Buffer.from(body, "latin1");
}

const staff = async () => {
    const people = [
        { role: "faculty" as const, firstName: "Liza", lastName: "Ramos", email: "faculty@demo.skillbridge.test" },
        { role: "reviewer" as const, firstName: "Rey", lastName: "Santos", email: "reviewer.santos@demo.skillbridge.test" },
        { role: "reviewer" as const, firstName: "Ana", lastName: "Cruz", email: "reviewer.cruz@demo.skillbridge.test" },
    ];
    let added = 0;
    for (const person of people) {
        if (await findUserRowByEmail(person.email)) continue;
        await createAccount({ ...person, password: PASSWORD, status: "active", emailVerified: true });
        added++;
    }
    return added;
}

const evaluation = async (adminId: number) => {
    const result = { consent: 0, checks: 0, feedback: 0, cases: 0, ratings: 0 };
    const random = seeded(2026);
    // two of every three eligible graduates take part (all who had joined before keep their choice)
    if ((await count("SELECT COUNT(*) FROM profiles WHERE research_consent = 1")) === 0) {
        const candidates = await pluck<number>(`
            SELECT u.id FROM users u JOIN profiles p ON p.user_id = u.id
            WHERE u.role = 'alumni' AND u.status = 'active' AND (SELECT COUNT(*) FROM user_skills s WHERE s.user_id = u.id) >= 3 ORDER BY u.id
        `);
        for (const [i, id] of Array.from(candidates.entries())) {
            if (i % 3 !== 2 && await setResearchConsent(id, true)) result.consent++;
        }
    }
    const taking = await listEligibleGraduates();

    // most read the explanation right; a few mix up "not met" and "unknown"
    if ((await count("SELECT COUNT(*) FROM understanding_checks")) === 0) {
        for (const [i, id] of Array.from(taking.entries())) {
            const best = (await rankedJobsFor(id))[0];
            if (!best) continue;
            const questions = understandingQuestions(best.match, `${id}:${best.job.id}`);
            // every sixth graduate gets one answer wrong (the usual slip: "not met" and "unknown" mixed up)
            const swap: Record<MatchStatus, MatchStatus> = { met: "unmet", unmet: "unknown", unknown: "unmet" };
            const wrong = i % 6 === 5 ? Math.max(0, questions.findIndex((q) => q.actual !== "met")) : -1;
            await saveUnderstandingCheck(id, best.job.id, questions.map((q, n) => ({
                key: q.key, label: q.label, actual: q.actual, answer: n === wrong ? swap[q.actual] : q.actual,
            })));
            result.checks++;
        }
    }

    if ((await count("SELECT COUNT(*) FROM evaluation_feedback")) === 0) {
        for (const id of taking.slice(0, Math.max(5, Math.round(taking.length * 0.8)))) {
            const answer = () => (random() < 0.75 ? 4 : 3) - (random() < 0.12 ? 1 : 0);
            if (await saveFeedback(id, { q1: answer(), q2: answer(), q3: answer(), q4: answer() - (random() < 0.3 ? 1 : 0), q5: answer(), q6: answer(), comment: "" })) result.feedback++;
        }
    }

    // the method is frozen, then each consenting graduate gets a blinded case
    if ((await count("SELECT COUNT(*) FROM eval_cases")) === 0) {
        await setWeightsFrozen(true);
        result.cases = (await createCases(adminId, random)).created;
    }

    // Simulated demo ratings (real ones come from people): two reviewers rate every case. A job counts as relevant when
    // no required credential is missing and it is in the graduate's career interests or a strong match; the second
    // reviewer disagrees now and then, so agreement is not perfect.
    const reviewers = await Promise.all(
        ["reviewer.santos@demo.skillbridge.test", "reviewer.cruz@demo.skillbridge.test"].map(async (email) => (await findUserRowByEmail(email))?.id),
    );
    if (reviewers.every(Boolean) && (await count("SELECT COUNT(*) FROM eval_ratings")) === 0) {
        const resultsData = await loadResultsData();
        for (const c of resultsData.cases) {
            const user = await findUserById(c.alumniId);
            if (!user) continue;
            const pool = Array.from(new Set([...c.skillbridge, ...c.baseline]));
            const interests = await pluck<string>("SELECT career_area FROM career_interests WHERE user_id = $1", [user.id]);
            for (const [r, reviewerId] of Array.from(reviewers.entries())) {
                const ratings = new Map<number, 0 | 1>();
                for (const jobId of pool) {
                    const job = await getJob(jobId);
                    const match = job ? await matchFor(user.id, job) : undefined;
                    let relevant = !!job && !!match && match.missingRequired.length === 0 && (interests.includes(job.careerArea) || match.score >= 60);
                    if (r === 1 && random() < 0.1) relevant = !relevant;
                    ratings.set(jobId, relevant ? 1 : 0);
                }
                await saveReviewerRatings(c.id, reviewerId!, ratings);
                result.ratings += ratings.size;
            }
        }
    }
    return result;
}

// Pia's first certificate has a checked proof and her second one waits for review; Maricel's licence waits too
const proofs = async (adminId: number) => {
    if ((await count("SELECT COUNT(*) FROM certification_evidence")) > 0) return 0;
    let added = 0;
    for (const [email, approveFirst] of [["pia.aquino@demo.skillbridge.test", true], ["maricel.santiago@demo.skillbridge.test", false]] as const) {
        const user = await findUserRowByEmail(email);
        if (!user) continue;
        const certs = await all<{ id: number, name: string, issuer: string }>(
            "SELECT c.id, cr.name, c.issuer FROM certifications c JOIN credentials cr ON cr.id = c.credential_id WHERE c.user_id = $1 ORDER BY c.id",
            [user.id],
        );
        for (const [i, cert] of Array.from(certs.slice(0, 2).entries())) {
            const pdf = samplePdf([`SAMPLE ONLY - Skillbridge demo`, `${cert.name}`, `Holder: ${user.first_name} ${user.last_name}`, `Issued by: ${cert.issuer || "Not given"}`]);
            const saved = await saveEvidenceUpload(new File([new Uint8Array(pdf)], "certificate.pdf"), user.id, cert.id);
            if (!saved.ok) continue;
            added++;
            if (approveFirst && i === 0) await reviewEvidence(cert.id, adminId, "approved", "");
        }
    }
    return added;
}

const invitation = async (adminId: number) => {
    if ((await count("SELECT COUNT(*) FROM employer_invites")) > 0) return 0;
    const admin = (await findUserById(adminId))!;
    const result = await inviteEmployer(admin, {
        email: "hr@bulacanfarmers.example", orgName: "Bulacan Farmers Cooperative",
        message: "Thank you for joining our agriculture job fair. Our graduates would love to see your openings on Skillbridge.",
    });
    return result.ok ? 1 : 0;
}

const rsvps = async (adminId: number) => {
    if ((await count("SELECT COUNT(*) FROM event_rsvps")) > 0) return 0;
    // an older demo database may have only past events by now: add one coming up, so RSVPs can be tried
    if ((await listUpcomingEvents("admin")).length === 0) {
        const at = (days: number, hour: number) => { const d = new Date(Date.now() + days * 86_400_000); d.setUTCHours(hour - 8, 0, 0, 0); return d.toISOString(); };
        await saveEvent(adminId, {
            title: "Skillbridge Job Fair: graduates of every program",
            description: "Meet employers hiring nurses, teachers, accountants, engineers, technicians, BPO and IT staff. Bring copies of your résumé and licences.",
            startsAt: at(14, 9), endsAt: at(14, 16), location: "Campus gymnasium", linkUrl: "", audience: "all", capacity: 60,
        });
    }
    const upcoming = await listUpcomingEvents("admin");
    if (upcoming[0] && !upcoming[0].capacity) await saveEvent(adminId, { ...upcoming[0], capacity: 60 }, upcoming[0].id);
    const alumni = await pluck<number>("SELECT id FROM users WHERE role = 'alumni' AND status = 'active' ORDER BY id");
    let added = 0;
    for (const [e, event] of Array.from(upcoming.slice(0, 3).entries())) {
        for (const [i, id] of Array.from(alumni.entries())) {
            if ((i + e) % 3 === 0) { await setRsvp(event.id, id, "going"); added++; }
            else if ((i + e) % 5 === 0) { await setRsvp(event.id, id, "interested"); added++; }
        }
    }
    return added;
}

export const seedResearch = async () => {
    const admin = await findUserRowByEmail("careers@demo.skillbridge.test");
    if (!admin) return null;
    const staffAdded = await staff();
    const research = await evaluation(admin.id);
    return { staff: staffAdded, ...research, proofs: await proofs(admin.id), invites: await invitation(admin.id), rsvps: await rsvps(admin.id) };
}
