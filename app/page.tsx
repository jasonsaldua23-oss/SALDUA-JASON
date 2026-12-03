import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, BriefcaseBusiness, GraduationCap, Route, UserRoundCheck, Users } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import SampleMatch from "@/components/brand/SampleMatch";
import { Button } from "@/components/ui/button";
import { CAREER_AREAS } from "@/lib/constants";
import { homePathFor } from "@/lib/auth/guards";
import { getCurrentUser } from "@/lib/auth/session";

const steps = [
    { icon: UserRoundCheck, title: "Build your profile", body: "Add your degree, skills with levels, licences, projects and work history. Career services verifies that you graduated." },
    { icon: BriefcaseBusiness, title: "See explained matches", body: "Every job shows a score and the reasons behind it: what you meet, what you don't, and what we can't tell yet." },
    { icon: Route, title: "Close the gap", body: "Turn missing skills into a plan with reviewed courses and target dates, and find a mentor who has done it." },
];

const audiences = [
    { icon: GraduationCap, title: "Graduates", body: "Nurses, teachers, accountants, engineers, technicians, IT staff and more: find your next role and help newer graduates as a mentor." },
    { icon: BriefcaseBusiness, title: "Employers", body: "Post openings in any field and see applicants ranked by how well they meet your requirements." },
    { icon: Users, title: "Career services", body: "Verify graduates, run the tracer survey, share announcements and track employment by program and batch." },
];

export default async function LandingPage({ searchParams }: { searchParams: { account?: string } }) {
  // members go straight to their home page
  const user = await getCurrentUser();
  if (user) redirect(homePathFor(user));
  const deleted = searchParams.account === "deleted";

  return (
    <>
      <header className="sticky top-0 z-40 border-b bg-card">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 lg:px-6">
          <Logo />
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" className="hidden px-3 sm:inline-flex"><Link href="/jobs">Browse jobs</Link></Button>
            <Button asChild variant="ghost" className="px-3"><Link href="/login">Sign in</Link></Button>
            <Button asChild className="px-3 sm:px-4"><Link href="/signup"><span className="sm:hidden">Join</span><span className="hidden sm:inline">Create an account</span></Link></Button>
          </div>
        </div>
      </header>

      <main id="main" className="flex-1">
        {deleted && (
          <p role="status" className="border-b bg-secondary px-4 py-3 text-center text-sm font-medium text-secondary-foreground">
            Your account and its data were deleted. Thank you for being part of Skillbridge.
          </p>
        )}
        <section className="border-b bg-card">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 md:py-20 lg:grid-cols-[1.1fr_1fr] lg:px-6">
            <div>
              <p className="inline-flex rounded-full bg-secondary px-3 py-1 text-sm font-medium text-secondary-foreground">For graduates of every program</p>
              <h1 className="mt-5 text-4xl font-semibold leading-[1.08] tracking-[-0.03em] sm:text-5xl lg:text-[3.5rem]">
                Find the work your skills are ready for.
              </h1>
              <p className="mt-5 max-w-xl text-lg text-muted-foreground">
                Skillbridge connects graduates with jobs, mentors and each other, and shows exactly why each job fits you, whatever you studied.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Button asChild size="lg">
                  <Link href="/signup">Join Skillbridge <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" /></Link>
                </Button>
                <Button asChild size="lg" variant="outline"><Link href="/login">Sign in</Link></Button>
              </div>
              <p className="mt-4 text-sm text-muted-foreground">
                Not ready to join?{" "}
                <Link href="/feed" className="font-semibold text-primary underline-offset-2 hover:underline">Look around first</Link>
                {" "}at the community, open jobs and events. No account needed.
              </p>
            </div>

            <SampleMatch />
          </div>
        </section>

        <section aria-labelledby="fields-heading" className="mx-auto max-w-6xl px-4 py-14 lg:px-6">
          <h2 id="fields-heading" className="text-2xl font-semibold">Every field has a place here</h2>
          <p className="mt-1 text-muted-foreground">Jobs, skills and mentors across 20 career areas.</p>
          <ul className="mt-6 flex flex-wrap gap-2">
            {CAREER_AREAS.map((area) => (
              <li key={area} className="rounded-full border bg-card px-3.5 py-1.5 text-sm">{area}</li>
            ))}
          </ul>
        </section>

        <section className="border-y bg-card">
          <div className="mx-auto max-w-6xl px-4 py-14 lg:px-6">
            <h2 className="text-2xl font-semibold">How it works</h2>
            <ol className="mt-8 grid gap-8 md:grid-cols-3">
              {steps.map(({ icon: Icon, title, body }, index) => (
                <li key={title}>
                  <div className="flex items-center gap-3">
                    <span className="tabular flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">{index + 1}</span>
                    <Icon className="h-5 w-5 text-primary" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 font-semibold">{title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14 lg:px-6">
          <h2 className="text-2xl font-semibold">Built for graduates and the people who hire them</h2>
          <ul className="mt-8 grid gap-4 md:grid-cols-3">
            {audiences.map(({ icon: Icon, title, body }) => (
              <li key={title} className="rounded-2xl border bg-card p-6">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-secondary text-primary">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{body}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="border-t bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-sm text-muted-foreground lg:px-6">
          <p className="font-medium text-foreground">Skillbridge · career matching and graduate tracing</p>
          <p>Match scores show alignment with stated requirements, not a prediction of being hired.</p>
        </div>
      </footer>
    </>
  );
}
