import {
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
  BookOpen,
} from "lucide-react";
import Link from "next/link";
import { Logo } from "@/shared/brand/logo";
import { buttonVariants } from "@/shared/ui/button";
import { AdvisorPreview } from "./advisor-preview";
import { OfficePreview } from "./office-preview";

const APP_NAME = "Student Success Advisor";

/**
 * The page a visitor sees before signing up. It is written for the buyer, an advising office, and treats students as
 * the people the office serves. Every claim is true of the app today; docs/org/approval-packet.md backs the trust line.
 */
export function OrgLanding() {
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-14 px-5 py-6 md:gap-20 md:py-8">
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

      <section className="grid items-center gap-10 md:grid-cols-[1.05fr_1fr] md:gap-12">
        <div className="space-y-6">
          <div className="space-y-4">
            <h1 className="font-heading text-4xl font-semibold leading-[1.08] tracking-tight md:text-6xl">
              All your academic answers, <span className="text-primary">in one place.</span>
            </h1>
            <p className="text-lg text-muted-foreground md:text-xl">
              Give every student a personal advisor, and your advising office a view of who needs a human. Advising that
              scales.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/pilot" className={buttonVariants({ size: "lg" })}>
              Request a pilot
            </Link>
            <a href="#pilot" className={buttonVariants({ size: "lg", variant: "outline" })}>
              How a pilot works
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
        <OfficePreview />
      </section>

      <section aria-labelledby="offices" className="space-y-6">
        <div className="space-y-2">
          <h2 id="offices" className="font-heading text-3xl font-semibold tracking-tight">
            Your office sees who needs a human, before they ask
          </h2>
          <p className="max-w-3xl text-muted-foreground">
            Advisors cannot watch every student. The Advisor watches the grades for them and brings the right students
            to the top.
          </p>
        </div>
        <ul className="grid gap-4 md:grid-cols-3">
          <Point
            icon={Eye}
            title="Alerts, early"
            body="A summary for each student and an alert when a grade drops, work goes missing, or a student goes quiet, so advisors spend their time where it counts."
          />
          <Point
            icon={UserCheck}
            title="Hand-offs to your office"
            body="When a student weighs a big decision, the Advisor sends them to you with a short brief and a booking link."
          />
          <Point
            icon={Users}
            title="Your school sign-in"
            body="Students and advisors join with their school account or an invite code. Your office sees only its own students."
          />
        </ul>
      </section>

      <section aria-labelledby="students" className="grid items-center gap-10 md:grid-cols-[1fr_1.1fr] md:gap-12">
        <div className="space-y-4">
          <h2 id="students" className="font-heading text-3xl font-semibold tracking-tight">
            Every student gets an advisor that knows their record
          </h2>
          <p className="text-muted-foreground">
            Students ask in plain words, at any hour, and get answers from everything your school already has. They
            never re-type a record, and your office never works from a second copy. Pilots start with what students
            bring; a school-wide connection follows once your IT team approves it.
          </p>
        </div>
        <AdvisorPreview />
      </section>

      <section aria-label="What students can ask" className="space-y-5">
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
            title="Your school's documents"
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
          <h2 id="how" className="font-heading text-3xl font-semibold tracking-tight">
            Answers your office can stand behind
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

      <section
        id="pilot"
        aria-labelledby="pilot-h"
        className="scroll-mt-6 space-y-6 rounded-2xl border bg-card p-6 md:p-10"
      >
        <div className="space-y-2">
          <h2 id="pilot-h" className="font-heading text-3xl font-semibold tracking-tight">
            How a pilot works
          </h2>
          <p className="max-w-3xl text-muted-foreground">
            Small and reversible. Students can start without touching your systems, and nothing is written back to them.
          </p>
        </div>
        <ol className="grid gap-4 md:grid-cols-3">
          <Step
            n={1}
            title="Connect"
            body="Set up school sign-in. Add Canvas and your student information system, read-only, once your IT team approves. Until then students bring their own link or upload."
          />
          <Step
            n={2}
            title="Students join"
            body="Send one link. Students join with their school account or an invite code, and finish a short setup that skips what the school already covers."
          />
          <Step
            n={3}
            title="Your office sees"
            body="Advisors get a summary and alerts for every student. Students get answers at any hour, and a hand-off to your office when it matters."
          />
        </ol>
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/pilot" className={buttonVariants({ size: "lg" })}>
            Request a pilot
          </Link>
          <span className="text-sm text-muted-foreground">We reply with what your IT team will want to review.</span>
        </div>
      </section>

      <footer className="space-y-2 border-t pt-4 text-xs text-muted-foreground">
        <p>
          Student or advisor?{" "}
          <Link href="/login" className="font-semibold text-primary underline underline-offset-4">
            Sign in
          </Link>{" "}
          or use the join link your advising office sent you.
        </p>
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

function Step({ n, title, body }: { n: number; title: string; body: string }) {
  return (
    <li className="space-y-2">
      <span className="flex size-9 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
        {n}
      </span>
      <h3 className="font-semibold">{title}</h3>
      <p className="text-sm text-muted-foreground">{body}</p>
    </li>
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
