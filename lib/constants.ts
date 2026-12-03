// Reference lists shared by the whole app (from the Skillbridge 2.0 proposal, widened to graduates of every program)

export const APP_NAME = "Skillbridge";
// shown as an example in the school field; graduates of any school can join
export const EXAMPLE_SCHOOL = "Bulacan State University – Meneses Campus";

// Skillbridge is a graduate (alumni) platform: no student accounts.
// Faculty and research reviewers are staff accounts that career services creates; nobody can sign up as one.
export const ROLES = ["alumni", "employer", "admin", "faculty", "reviewer"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
    alumni: "Graduate",
    employer: "Employer",
    admin: "Career services (admin)",
    faculty: "Faculty",
    reviewer: "Research reviewer",
};

// The community: people with profiles who post, connect, message and appear in search.
// Staff roles only see their own pages: faculty read aggregate reports, reviewers rate blinded evaluation cases.
export const COMMUNITY_ROLES = ["alumni", "employer", "admin"] as const satisfies readonly Role[];
export type CommunityRole = (typeof COMMUNITY_ROLES)[number];
export const STAFF_ROLES = ["faculty", "reviewer"] as const satisfies readonly Role[];
export type StaffRole = (typeof STAFF_ROLES)[number];
export const isCommunityRole = (role: Role): role is CommunityRole => (COMMUNITY_ROLES as readonly Role[]).includes(role);

// every field a graduate can work in; jobs, work history, interests, mentor topics and the skills catalogue use them
export const CAREER_AREAS = [
    "Accounting & Finance",
    "Agriculture & Environment",
    "Arts, Media & Communication",
    "Business & Management",
    "Computing & IT",
    "Construction & Civil Works",
    "Customer Service & BPO",
    "Drafting & Design",
    "Education & Training",
    "Electrical & Electronics",
    "Engineering",
    "Healthcare & Nursing",
    "Hospitality & Tourism",
    "Law, Government & Public Safety",
    "Maintenance & Facilities",
    "Manufacturing & Production",
    "Sales & Marketing",
    "Science & Laboratory",
    "Social & Community Services",
    "Transport & Logistics",
] as const;
export type CareerArea = (typeof CAREER_AREAS)[number];

// work history can also be outside every career area; it then counts toward no job's experience
export const WORK_AREAS = [...CAREER_AREAS, "Other field"] as const;

export const EMPLOYMENT_TYPES = ["Full-time", "Part-time", "Contract", "Self-employed", "Internship / OJT"] as const;

// suggestions for the degree program field; graduates can also type a program that is not listed
export const DEGREE_PROGRAMS = [
    "AB Communication",
    "AB Political Science",
    "AB Psychology",
    "Bachelor of Elementary Education",
    "Bachelor of Industrial Technology – Computer Technology",
    "Bachelor of Industrial Technology – Drafting Technology",
    "Bachelor of Industrial Technology – Electrical Technology",
    "Bachelor of Industrial Technology – Electronics Technology",
    "Bachelor of Industrial Technology – Machine Technology",
    "Bachelor of Secondary Education",
    "Bachelor of Technical-Vocational Teacher Education",
    "BS Accountancy",
    "BS Agriculture",
    "BS Architecture",
    "BS Biology",
    "BS Business Administration",
    "BS Civil Engineering",
    "BS Computer Engineering",
    "BS Computer Science",
    "BS Criminology",
    "BS Electrical Engineering",
    "BS Electronics Engineering",
    "BS Entrepreneurship",
    "BS Environmental Science",
    "BS Hospitality Management",
    "BS Information Technology",
    "BS Mechanical Engineering",
    "BS Medical Technology",
    "BS Nursing",
    "BS Office Administration",
    "BS Pharmacy",
    "BS Psychology",
    "BS Social Work",
    "BS Tourism Management",
    "Diploma or TVET program",
    "Master's or doctoral degree",
] as const;

// mutually exclusive places, from the provinces around the founding campus to anywhere in the country or abroad
export const REGIONS = [
    "Bulacan", "Pampanga", "Other Central Luzon", "Metro Manila", "CALABARZON", "Other Luzon", "Visayas", "Mindanao", "Overseas", "Remote / hybrid",
] as const;

export const EMPLOYMENT_STATUSES = [
    "Employed, relevant field",
    "Employed, other field",
    "Seeking employment",
    "Self-employed",
] as const;

export const SKILL_LEVELS = { 1: "Basic", 2: "Working", 3: "Advanced" } as const;
export type SkillLevel = keyof typeof SKILL_LEVELS;

// what each level means, so people rate themselves the same way
export const SKILL_LEVEL_OPTIONS: { value: SkillLevel, label: string, description: string }[] = [
    { value: 1, label: "Basic", description: "I learned it and can do simple tasks with guidance." },
    { value: 2, label: "Working", description: "I use it on my own in real work." },
    { value: 3, label: "Advanced", description: "I handle complex work with it and can teach others." },
];

// feed reactions, under Skillbridge's own names
export const REACTION_TYPES = ["like", "congrats", "support", "helpful", "inspiring"] as const;
export type ReactionType = (typeof REACTION_TYPES)[number];
export const REACTION_LABELS: Record<ReactionType, string> = {
    like: "Like", congrats: "Congrats", support: "Support", helpful: "Helpful", inspiring: "Inspiring",
};

export const REPORT_REASONS = [
    "Spam or scam",
    "Harassment or hate",
    "False or misleading",
    "Inappropriate content",
    "Something else",
] as const;

export const WORK_MODES = { onsite: "On-site", hybrid: "Hybrid", remote: "Remote" } as const;
export const JOB_TYPES = { full_time: "Full-time", part_time: "Part-time", contract: "Contract", internship: "Internship / OJT" } as const;
export const APPLICATION_STATUSES = {
    received: "Received", shortlisted: "Shortlisted", interview: "Interview", not_selected: "Not selected", hired: "Hired",
} as const;

export const POST_MAX_LENGTH = 3000;
export const COMMENT_MAX_LENGTH = 1250;

// proposal weights; admin can change them in settings
export const DEFAULT_MATCH_WEIGHTS = { skills: 50, cred: 20, exp: 20, pref: 10 } as const;

// what alumni mentors can help with
export const MENTOR_TOPICS = [
    ...CAREER_AREAS,
    "Job hunting and interviews",
    "Licensure and certification",
    "First job and workplace skills",
    "Further studies",
    "Starting a business",
] as const;

export const SESSION_MODES = { online: "Online", in_person: "In person" } as const;
export const MENTORSHIP_STATUSES = {
    pending: "Waiting for reply", accepted: "Active", declined: "Declined", cancelled: "Cancelled", ended: "Ended",
} as const;
export const SESSION_STATUSES = { proposed: "Proposed", confirmed: "Confirmed", cancelled: "Cancelled", done: "Done" } as const;
