// Every main page, as each kind of member: no sideways scrolling on phones, and no serious accessibility problems (axe, WCAG 2.1 A and AA).
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { scalar } from "@/lib/db";
import { createAccount } from "@/lib/auth/service";
import { saveEvent } from "@/models/campus.model";
import { createJob } from "@/models/job.model";
import { saveMentorSettings } from "@/models/mentorship.model";
import { findUserById } from "@/models/user.model";
import { PASSWORD, createEmployer, createMember, signIn, uniqueEmail, uniqueName } from "./helpers";

const skill = async (name: string) => (await scalar<number>("SELECT id FROM skills WHERE name = $1", [name]))!;

const check = async (page: Page, path: string) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const problems: string[] = [];
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 1) problems.push(`${path}: ${overflow}px wider than the screen`);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    for (const violation of violations.filter((v) => v.impact === "serious" || v.impact === "critical")) {
        problems.push(`${path}: ${violation.id} (${violation.impact}) ${violation.help}: ${violation.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
    }
    return problems;
};

const checkAll = async (page: Page, paths: string[]) => {
    const problems: string[] = [];
    for (const path of paths) problems.push(...await check(page, path));
    expect(problems, problems.join("\n")).toEqual([]);
};

test.describe.configure({ timeout: 240_000 });

test("signed-out pages", async ({ page }, testInfo) => {
    const employer = await createEmployer(uniqueEmail("qa-guest", testInfo.project.name), "Preview Works");
    const jobId = await createJob(employer, {
        orgName: "Preview Works", title: "Production Helper", description: "Help the line team and keep the area clean.",
        careerArea: "Manufacturing & Production", region: "Bulacan", location: "Malolos", workMode: "onsite", jobType: "full_time", minYears: 0, salary: "",
        closesOn: null, skills: [{ skillId: await skill("Quality inspection"), level: 1, essential: true }], credentials: [],
    });
    // the guest preview pages too
    await checkAll(page, ["/", "/login", "/signup", "/forgot-password", "/privacy", "/feed", "/jobs", `/jobs/${jobId}`, "/events"]);
});

test("the sign-up details form", async ({ page }, testInfo) => {
    const email = uniqueEmail("qa-onboarding", testInfo.project.name);
    await createAccount({ role: "alumni", firstName: "New", lastName: "Graduate", email, password: PASSWORD, status: "onboarding", emailVerified: true });
    await signIn(page, email);
    await checkAll(page, ["/onboarding"]);
});

test("the employer details form", async ({ page }, testInfo) => {
    const email = uniqueEmail("qa-onboarding-employer", testInfo.project.name);
    await createAccount({ role: "employer", firstName: "New", lastName: "Employer", email, password: PASSWORD, status: "onboarding", emailVerified: true });
    await signIn(page, email);
    await checkAll(page, ["/onboarding"]);
    await page.screenshot({ path: testInfo.outputPath("employer-details.png"), fullPage: true });
});

test("alumni pages", async ({ page }, testInfo) => {
    const project = testInfo.project.name;
    const employer = await createEmployer(uniqueEmail("qa-employer", project), "Quality Works");
    const jobId = await createJob(employer, {
        orgName: "Quality Works", title: "QA Technician", description: "Check parts against drawings and keep inspection records.",
        careerArea: "Manufacturing & Production", region: "Bulacan", location: "Malolos", workMode: "onsite", jobType: "full_time", minYears: 1, salary: "₱18,000",
        closesOn: null, skills: [{ skillId: await skill("Quality inspection"), level: 2, essential: true }], credentials: [{ name: "DOLE 40-hour Basic OSH Training", mandatory: true }],
    });
    const mentor = await createMember(uniqueEmail("qa-mentor", project), "active", uniqueName("Mentor"));
    await saveMentorSettings(mentor, { accepting: true, maxMentees: 2, availability: "Weekends", about: "", topics: ["Manufacturing & Production"] });
    const email = uniqueEmail("qa-alumni", project);
    const name = uniqueName("Quality");
    const slug = (await findUserById(await createMember(email, "active", name)))!.slug;
    await signIn(page, email);
    await checkAll(page, [
        "/feed", "/network", "/alumni", "/jobs", `/jobs/${jobId}`, `/jobs/${jobId}/gap`, `/jobs/${jobId}/apply`, "/applications", "/jobs/saved", "/plans",
        "/career", "/career/feedback", "/mentorship", "/mentorship/find", "/mentorship/settings", `/mentorship/request/${mentor}`, "/tracer", "/events",
        "/messaging", "/notifications", "/search?q=quality", "/settings", `/u/${slug}`,
    ]);
});

test("employer pages", async ({ page }, testInfo) => {
    const email = uniqueEmail("qa-employer2", testInfo.project.name);
    const employer = await createEmployer(email, "Quality Works");
    const jobId = await createJob(employer, {
        orgName: "Quality Works", title: "Line Leader", description: "Lead a production line of twelve operators.",
        careerArea: "Manufacturing & Production", region: "Pampanga", location: "", workMode: "onsite", jobType: "full_time", minYears: 2, salary: "",
        closesOn: null, skills: [{ skillId: await skill("Teamwork"), level: 3, essential: true }], credentials: [],
    });
    await signIn(page, email);
    await checkAll(page, ["/feed", "/hiring", `/hiring/candidates?job=${jobId}`, "/jobs", "/jobs/new", `/jobs/${jobId}`, `/jobs/${jobId}/edit`, `/jobs/${jobId}/applicants`, "/events", "/search?q=line"]);
});

test("career services pages", async ({ page }, testInfo) => {
    const adminEmail = uniqueEmail("qa-admin", testInfo.project.name);
    const adminId = await createAccount({ role: "admin", firstName: "Career", lastName: "QA", email: adminEmail, password: PASSWORD, status: "active", emailVerified: true });
    const startsAt = new Date(Date.now() + 7 * 86_400_000).toISOString();
    const eventId = await saveEvent(adminId, {
        title: `QA Event ${testInfo.project.name}`, description: "Accessibility check event.", startsAt, endsAt: null,
        location: "Campus gym", linkUrl: "", audience: "all", capacity: 30,
    });
    await signIn(page, adminEmail);
    await checkAll(page, [
        "/admin", "/admin/verifications", "/admin/evidence", "/admin/users", "/admin/invites", "/admin/reports", "/admin/posts", "/admin/jobs", "/admin/catalogue",
        "/admin/catalogue?tab=credentials", "/admin/catalogue?tab=resources", "/admin/settings", "/admin/announcements", "/admin/announcements/new", "/admin/events",
        "/admin/events/new", `/admin/events/${eventId}/attendees`, "/admin/tracer", "/admin/outcomes", "/admin/evaluation", "/admin/audit", "/dev/mailbox",
    ]);
});

test("faculty pages", async ({ page }, testInfo) => {
    const email = uniqueEmail("qa-faculty", testInfo.project.name);
    await createAccount({ role: "faculty", firstName: "Liza", lastName: "Faculty", email, password: PASSWORD, status: "active", emailVerified: true });
    await signIn(page, email);
    await checkAll(page, ["/outcomes", "/outcomes/tracer", "/events", "/settings"]);
});

test("reviewer pages", async ({ page }, testInfo) => {
    const email = uniqueEmail("qa-reviewer", testInfo.project.name);
    await createAccount({ role: "reviewer", firstName: "Rey", lastName: "Reviewer", email, password: PASSWORD, status: "active", emailVerified: true });
    await signIn(page, email);
    await checkAll(page, ["/review", "/settings"]);
});
