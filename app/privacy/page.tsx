import type { Metadata } from "next";
import { Logo } from "@/components/brand/Logo";

export const metadata: Metadata = { title: "Privacy notice" };

// Plain-language draft. A Data Protection Officer must review it against the Data Privacy Act (RA 10173).
export default function PrivacyPage() {
    return (
        <>
            <header className="border-b bg-card">
                <div className="mx-auto flex h-16 max-w-3xl items-center px-4"><Logo /></div>
            </header>
            <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
                <article className="space-y-5 rounded-2xl border bg-card p-6 text-sm leading-relaxed">
                    <h1 className="text-2xl font-bold tracking-tight">Privacy notice</h1>
                    <p className="rounded-md bg-gold/10 px-3 py-2 text-xs">Draft for review by a Data Protection Officer.</p>
                    <section>
                        <h2 className="font-semibold">What we collect</h2>
                        <p>
                            Your name, email, account type, and the details you add: school, degree program, student ID number, graduation year, date of birth, mobile
                            number, address, employment, profile, skills, work history, certificates (and any photo or PDF of them you attach), posts, messages, job
                            applications, event replies and tracer survey answers. Employers give their organization&apos;s details.
                        </p>
                    </section>
                    <section>
                        <h2 className="font-semibold">Why</h2>
                        <p>
                            To verify that you graduated from the school you named, to match you with jobs and mentors, to let you connect and message other members, and to
                            produce employment statistics in which no individual can be identified.
                        </p>
                    </section>
                    <section>
                        <h2 className="font-semibold">Who sees it</h2>
                        <p>
                            Career services sees what it needs to verify accounts, check certificate proofs and keep the community safe. Other members see your profile and
                            posts. Employers see your application details only when you apply, after you preview exactly what they will receive; they see whether career
                            services checked a certificate, never the file itself. Faculty see only totals for groups of five or more graduates.
                        </p>
                    </section>
                    <section>
                        <h2 className="font-semibold">The Skillbridge evaluation (optional)</h2>
                        <p>
                            If you agree in Settings, research reviewers rate how relevant some jobs are for a copy of your profile without your name, email or ID number,
                            and your understanding check and questionnaire answers are counted in totals. Saying no changes nothing else, and you can leave at any time:
                            your case and answers are then no longer used.
                        </p>
                    </section>
                    <section>
                        <h2 className="font-semibold">How it is protected</h2>
                        <p>
                            Passwords are stored only in scrambled (hashed) form. Your date of birth, mobile number and student ID number are encrypted in the database.
                            Sign-in on a new device needs a code sent to your email. Uploaded files are kept outside the public website and shown only to the people above.
                        </p>
                    </section>
                    <section>
                        <h2 className="font-semibold">Your rights</h2>
                        <p>
                            You can see and correct your details at any time. In Settings → Your data you can download everything Skillbridge keeps about you, and delete
                            your account, which removes your profile, posts, messages, applications, files and answers for good. A record of security events (such as
                            sign-ins and the deletion itself) stays in the audit log, which only career services can read, so that misuse can still be investigated.
                        </p>
                    </section>
                </article>
            </main>
        </>
    );
}
