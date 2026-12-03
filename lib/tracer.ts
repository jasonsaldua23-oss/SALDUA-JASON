// Graduate tracer survey, from the Skillbridge 2.0 proposal (skillbridge-v2/src/Tracer.php): adapted from a campus
// tracer instrument and CHED's Graduate Tracer Survey. Results are reported only in aggregate, and groups with fewer than
// MIN_GROUP responses are hidden so nobody can be picked out.
import type { EMPLOYMENT_STATUSES } from "@/lib/constants";
import { toCsv } from "@/lib/csv";

export const MIN_GROUP = 5;
export const STALE_DAYS = 365;     // after a year, graduates are asked to update their answers

export type TracerQuestion = {
    key: string,
    label: string,
    type: "choice" | "multi" | "text" | "url" | "textarea",
    options?: readonly string[],
    when?: { key: string, values: readonly string[] },   // asked only when an earlier answer is one of these
    optional?: boolean,
};

const EMPLOYED = { key: "employed", values: ["Yes"] } as const;
const WORKED_OR_LOOKING = { key: "employed", values: ["Yes", "No"] } as const;

export const TRACER_QUESTIONS: TracerQuestion[] = [
    { key: "sex", label: "Sex", type: "choice", options: ["Female", "Male", "Prefer not to say"] },
    { key: "civil_status", label: "Civil status", type: "choice", options: ["Single", "Married", "Separated or widowed", "Prefer not to say"] },
    { key: "address", label: "Present address (city or municipality, and province)", type: "text" },
    { key: "facebook", label: "Facebook profile link, so your school can reach you for future tracer studies", type: "url", optional: true },
    { key: "honors", label: "Honors or awards received in college", type: "text", optional: true },
    { key: "further_study", label: "Have you taken further study or training since graduating?", type: "choice", options: ["No", "Yes, a TESDA or short course", "Yes, a degree or graduate study"] },
    { key: "employed", label: "Are you presently employed?", type: "choice", options: ["Yes", "No", "Never been employed"] },
    { key: "employment_type", label: "Present employment status", type: "choice", options: ["Regular or permanent", "Contractual", "Temporary", "Casual", "Self-employed"], when: EMPLOYED },
    { key: "job_level", label: "Job level", type: "choice", options: ["Rank and file or clerical", "Professional, technical or supervisory", "Managerial or executive", "Self-employed"], when: EMPLOYED },
    { key: "work_place", label: "Place of work", type: "choice", options: ["Local", "Abroad"], when: EMPLOYED },
    { key: "related", label: "Is your present job related to your degree?", type: "choice", options: ["Yes", "No"], when: EMPLOYED },
    { key: "income", label: "Present gross monthly income", type: "choice", when: EMPLOYED,
        options: ["Below ₱10,000", "₱10,000 to ₱14,999", "₱15,000 to ₱19,999", "₱20,000 to ₱24,999", "₱25,000 to ₱29,999", "₱30,000 and above", "Prefer not to say"] },
    { key: "unemployed_reason", label: "Main reason you are not employed", type: "choice", when: { key: "employed", values: ["No", "Never been employed"] },
        options: ["Further study", "Family concern", "Health-related", "Lack of work experience", "No job opportunity", "Did not look for a job", "Other"] },
    { key: "first_job_time", label: "How long did it take to land your first job after graduating?", type: "choice", when: WORKED_OR_LOOKING,
        options: ["Less than 1 month", "1 to 6 months", "7 to 11 months", "1 year to less than 2 years", "2 years or more"] },
    { key: "found_by", label: "How did you find your first job?", type: "choice", when: WORKED_OR_LOOKING,
        options: ["Advertisement", "Walk-in application", "Recommended by someone", "Information from friends", "Arranged by the school's job placement office",
            "Family business", "Job fair or PESO", "Online job site or social media", "Through Skillbridge", "Other"] },
    { key: "competencies", label: "Which competencies learned in college have been useful in your work? Choose all that apply.", type: "multi", when: WORKED_OR_LOOKING,
        options: ["Communication", "Human relations", "Entrepreneurial", "Information technology", "Problem solving", "Critical thinking", "Technical skills of my major"] },
    { key: "suggestions", label: "Suggestions to improve the curriculum", type: "textarea", optional: true },
];

export type TracerAnswers = Record<string, string | string[]>;

export const applies = (question: TracerQuestion, answers: TracerAnswers) =>
    !question.when || question.when.values.includes(String(answers[question.when.key] ?? ""));

const FACEBOOK = /^https?:\/\/([a-z0-9-]+\.)?(facebook\.com|fb\.com)\/\S+$/i;

// the answers kept (only questions that apply, only offered options) and an error for each question still to answer
export const readAnswers = (formData: FormData) => {
    const answers: TracerAnswers = {};
    for (const question of TRACER_QUESTIONS) {
        if (question.type === "multi") answers[question.key] = formData.getAll(question.key).map(String).filter((value) => question.options!.includes(value));
        else {
            const value = String(formData.get(question.key) ?? "").trim();
            answers[question.key] = question.type === "choice" ? (question.options!.includes(value) ? value : "") : value.slice(0, question.type === "textarea" ? 2000 : 255);
        }
    }
    const errors: Record<string, string[]> = {};
    for (const question of TRACER_QUESTIONS) {
        if (!applies(question, answers)) { delete answers[question.key]; continue; }
        const value = answers[question.key];
        if (!question.optional && (value === "" || (Array.isArray(value) && value.length === 0))) {
            errors[question.key] = [question.type === "multi" ? "Choose at least one." : question.type === "choice" ? "Choose an answer." : "Answer this question."];
        }
    }
    if (answers.facebook && !FACEBOOK.test(String(answers.facebook))) errors.facebook = ["The link should look like https://www.facebook.com/your.name"];
    return { answers, errors };
}

// employment status implied by the answers, in the categories the rest of Skillbridge uses
export const employmentStatusOf = (answers: TracerAnswers): (typeof EMPLOYMENT_STATUSES)[number] => {
    if (answers.employed !== "Yes") return "Seeking employment";
    if (answers.employment_type === "Self-employed") return "Self-employed";
    return answers.related === "Yes" ? "Employed, relevant field" : "Employed, other field";
}

export type QuestionSummary = { key: string, label: string, asked: number, counts: { option: string, count: number }[] };

// counts per question among the people it applied to
export const summarize = (responses: TracerAnswers[]) => ({
    responses: responses.length,
    questions: TRACER_QUESTIONS.filter((q) => q.options).map((question): QuestionSummary => {
        const asked = responses.filter((answers) => question.key in answers);
        return {
            key: question.key, label: question.label, asked: asked.length,
            counts: question.options!.map((option) => ({
                option, count: asked.filter((answers) => ([] as string[]).concat(answers[question.key]).includes(option)).length,
            })),
        };
    }),
    suggestions: responses.map((answers) => String(answers.suggestions ?? "")).filter(Boolean),
});

// one row per batch, program, question and answer; groups and conditional questions under MIN_GROUP responses are left out
export const summaryCsv = (groups: { gradYear: number, program: string, responses: TracerAnswers[] }[]) => {
    const rows: (string | number)[][] = [["Batch", "Program", "Responses", "Question", "Answer", "Count", "Percent of those asked"]];
    for (const group of groups) {
        if (group.responses.length < MIN_GROUP) continue;
        for (const question of summarize(group.responses).questions) {
            if (question.asked < MIN_GROUP) continue;
            for (const { option, count } of question.counts) {
                rows.push([group.gradYear, group.program, group.responses.length, question.label, option, count,
                    question.asked ? Math.round((count / question.asked) * 100) : 0]);
            }
        }
    }
    return toCsv(rows);
}
