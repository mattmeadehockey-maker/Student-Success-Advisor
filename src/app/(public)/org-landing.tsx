import {
  BookOpen,
  Calculator,
  Database,
  Eye,
  FileText,
  GraduationCap,
  LineChart,
  LogIn,
  MessageSquareText,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { Logo } from "@/shared/brand/logo";
import { buttonVariants } from "@/shared/ui/button";
import { AdvisorPreview } from "./advisor-preview";

const APP_NAME = "Student Success Advisor";

/**
 * The page a visitor sees before signing up. It leads with the advising office (the buyer) and gives students their own
 * section. Every claim here is true of the app today; docs/org/approval-packet.md is the source for the trust line.
 */
export function OrgLanding() {
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-12 px-5 py-6 md:gap-16 md:py-8">
      <header className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-3 text-lg font-semibold max-sm:gap-2 max-sm:text-[15px]">
          <Logo size={32} decorative />
          {APP_NAME}
        </span>
        <Link
          href="/login"
          className={buttonVariants({
            variant: "outline",
            className: "shrink-0 border-foreground/30 bg-card font-semibold shadow-sm",
          })}
        >
          <LogIn className="size-4" aria-hidden />
          Sign in
        </Link>
      </header>

      <section className="grid items-center gap-8 md:grid-cols-2 md:gap-10">
        <div className="space-y-6">
          <div className="space-y-4">
            <h1 className="font-heading text-4xl font-semibold leading-[1.1] tracking-tight md:text-5xl">
              All your academic answers, <span className="text-primary">in one place.</span>
            </h1>
            <p className="text-lg text-muted-foreground">
              Advising that scales: give every student a personal advisor, and every advising office a view of who needs
              a human.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/pilot" className={buttonVariants({ size: "lg" })}>
              Request a pilot
            </Link>
            {/* A plain link, not next/link: opening the demo seeds data, so it must never be prefetched. */}
            <a href="/demo" className={buttonVariants({ size: "lg", variant: "outline" })}>
              Try the student demo
            </a>
          </div>
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
            <span>
              Advise-only: it never writes to Workday or Canvas, and advisors never see a student&apos;s chats. Your IT
              team can ask us for the approval packet.{" "}
              <Link href="/privacy" className="underline underline-offset-4">
                Read the privacy notice
              </Link>
              .
            </span>
          </p>
        </div>
        <AdvisorPreview />
      </section>

      <section aria-labelledby="ask" className="space-y-5">
        <div className="space-y-2">
          <h2 id="ask" className="font-heading text-2xl font-semibold tracking-tight">
            Ask anything. It answers from your real records.
          </h2>
          <p className="max-w-3xl text-muted-foreground">
            Not just grade math. Students ask in plain words and the Advisor answers from everything your school already
            has, so nobody re-types a record and advisors never work from a second copy. Pilots start with what students
            bring; a school-wide connection follows once your IT team approves it.
          </p>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Source
            icon={Database}
            title="Canvas and course sites"
            asks={["What is due this week?", "Which quiz hurt my grade most?"]}
          />
          <Source
            icon={BookOpen}
            title="Syllabi"
            asks={["Is my lowest quiz dropped?", "What is the late policy in HIST 115?"]}
          />
          <Source
            icon={FileText}
            title="School documents"
            asks={["Can I take this pass/fail?", "When is the withdrawal deadline?"]}
          />
          <Source
            icon={GraduationCap}
            title="Student records, like Workday"
            asks={["What do I still need for my concentration?", "Am I on track to graduate?"]}
          />
        </ul>
      </section>

      <section aria-labelledby="how" className="space-y-5">
        <div className="space-y-2">
          <h2 id="how" className="font-heading text-2xl font-semibold tracking-tight">
            Answers you can trust
          </h2>
          <p className="max-w-3xl text-muted-foreground">
            It is not a chatbot guessing. Each answer is built in three layers, and the numbers never come from the
            language model.
          </p>
        </div>
        <ol className="grid gap-4 md:grid-cols-3">
          <Layer
            n={1}
            icon={Calculator}
            title="Exact math for what is known"
            body="Grading weights, dropped scores, GPA and what a student needs for each letter grade are calculated, not estimated. The same record always gives the same answer."
          />
          <Layer
            n={2}
            icon={LineChart}
            title="Projections for what is next"
            body="From a student's own pace it projects the final grade and a low, likely and high GPA for the term, and flags a course falling below goal. Estimates are labelled as estimates."
          />
          <Layer
            n={3}
            icon={MessageSquareText}
            title="Plain words on top"
            body="A language model explains the result and cites the syllabus or handbook behind each rule. When a decision is hard to undo, it sends the student to a human advisor."
          />
        </ol>
      </section>

      <section aria-labelledby="offices" className="space-y-5">
        <h2 id="offices" className="font-heading text-2xl font-semibold tracking-tight">
          For advising offices
        </h2>
        <ul className="grid gap-4 md:grid-cols-3">
          <Point
            icon={Eye}
            title="See who is slipping, early"
            body="A summary for each student and an alert when a grade drops or work goes missing, so advisors spend their time on the students who need them."
          />
          <Point
            icon={UserCheck}
            title="Hand-offs to a human"
            body="When a student weighs a big decision, the Advisor sends them to your office with a short brief and a booking link."
          />
          <Point
            icon={Users}
            title="Sign in with your school"
            body="Students and advisors join with their school account or an invite code. Your office sees only its own students."
          />
        </ul>
        <Link href="/pilot" className={buttonVariants({ variant: "outline" })}>
          Request a pilot
        </Link>
      </section>

      <section aria-labelledby="students" className="space-y-5">
        <h2 id="students" className="font-heading text-2xl font-semibold tracking-tight">
          For students
        </h2>
        <ul className="grid gap-4 md:grid-cols-3">
          <Point
            icon={GraduationCap}
            title="Know where every grade stands"
            body="Link Canvas or drop in a screenshot, add your syllabi, and see every grade and what is due."
          />
          <Point
            icon={LineChart}
            title="See it before the exam"
            body="Slide a score to see what it does to your course, your semester and your GPA."
          />
          <Point
            icon={ShieldCheck}
            title="Yours to control"
            body="Your chats and journal stay private. Settings shows exactly what your school can see, and you can delete your account."
          />
        </ul>
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/signup" className={buttonVariants({ variant: "outline" })}>
            Create an account
          </Link>
          <span className="text-sm text-muted-foreground">
            Joining through your school? Use the link your advising office sent you, or{" "}
            <Link href="/login" className="font-semibold text-primary underline underline-offset-4">
              sign in with your school email
            </Link>
            .
          </span>
        </div>
      </section>

      <footer className="space-y-1 border-t pt-4 text-xs text-muted-foreground">
        <p>
          <Link href="/privacy" className="underline underline-offset-4">
            Privacy
          </Link>{" "}
          ·{" "}
          <Link href="/terms" className="underline underline-offset-4">
            Terms
          </Link>
        </p>
        <p>
          Not affiliated with any school. Grades shown are estimates; Canvas and your registrar are the official record.
        </p>
      </footer>
    </main>
  );
}

function Source({
  icon: Icon,
  title,
  asks,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  asks: string[];
}) {
  return (
    <li className="space-y-3 rounded-xl border bg-card p-4">
      <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary" aria-hidden>
        <Icon className="size-5" />
      </span>
      <h3 className="font-semibold">{title}</h3>
      <ul className="space-y-1.5 text-sm text-muted-foreground">
        {asks.map((q) => (
          <li key={q} className="rounded-lg bg-muted px-2.5 py-1.5">
            &ldquo;{q}&rdquo;
          </li>
        ))}
      </ul>
    </li>
  );
}

function Point({
  icon: Icon,
  title,
  body,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  body: string;
}) {
  return (
    <li className="space-y-2 rounded-xl border bg-card p-4">
      <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary" aria-hidden>
        <Icon className="size-5" />
      </span>
      <h3 className="font-semibold">{title}</h3>
      <p className="text-sm text-muted-foreground">{body}</p>
    </li>
  );
}

function Layer({
  n,
  icon: Icon,
  title,
  body,
}: {
  n: number;
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  body: string;
}) {
  return (
    <li className="space-y-2 rounded-xl border bg-card p-4">
      <div className="flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary" aria-hidden>
          <Icon className="size-5" />
        </span>
        <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Layer {n}</span>
      </div>
      <h3 className="font-semibold">{title}</h3>
      <p className="text-sm text-muted-foreground">{body}</p>
    </li>
  );
}
