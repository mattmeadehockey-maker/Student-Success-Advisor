import {
  Calculator,
  Check,
  Database,
  Eye,
  FileText,
  GraduationCap,
  LineChart,
  LogIn,
  MessageSquareText,
  ShieldCheck,
  Zap,
  BookOpen,
} from "lucide-react";
import Link from "next/link";
import { Wordmark } from "@/shared/brand/logo";
import { cn } from "@/shared/lib/utils";
import { buttonVariants } from "@/shared/ui/button";
import { AdvisorPreview } from "./advisor-preview";
import { HeroScenes } from "./hero-scenes";
import { ScrollFlow } from "./scroll-flow";
import { SemesterTimeline } from "./semester-timeline";

/**
 * The page a visitor sees before signing up. It is written for the buyer, an advising office, and treats students as
 * the people the office serves. Every claim is true of the app today; docs/org/approval-packet.md backs the trust line.
 */
export function OrgLanding() {
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-9 px-5 py-4 md:gap-12 md:py-6">
      <ScrollFlow />
      <header className="flex items-center justify-between gap-3">
        <Link href="/welcome" className="min-w-0">
          <Wordmark className="text-xl max-sm:text-lg md:text-3xl" />
        </Link>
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

      <section className="grid items-center gap-6 md:grid-cols-[1.05fr_1fr] md:gap-8">
        <div className="space-y-6">
          <div className="space-y-4">
            <h1 className="font-heading text-4xl leading-[1.06] font-semibold tracking-tight md:text-[3.4rem]">
              <span className="hero-in block text-balance">All your academic answers,</span>
              <span className="hero-in block text-primary" style={{ "--i": 1 } as React.CSSProperties}>
                in one place.
              </span>
            </h1>
            <p
              className="hero-in max-w-lg text-lg leading-relaxed text-pretty text-foreground/70 md:text-xl"
              style={{ "--i": 2 } as React.CSSProperties}
            >
              Give every student a personal advisor, and your advising office a view of who needs a human.
            </p>
          </div>
          <div className="hero-in flex flex-wrap items-center gap-3" style={{ "--i": 3 } as React.CSSProperties}>
            <Link href="/pilot" className={buttonVariants({ size: "lg" })}>
              Request access
            </Link>
            {/* A plain link, not next/link: opening the demo seeds data, so it must never be prefetched. */}
            <a href="/demo" className={buttonVariants({ size: "lg", variant: "outline" })}>
              Walk through the student view
            </a>
          </div>
          <p
            className="hero-in flex items-start gap-2 text-sm text-muted-foreground"
            style={{ "--i": 4 } as React.CSSProperties}
          >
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
        <HeroScenes />
      </section>

      <section aria-labelledby="value" className="space-y-5">
        <SectionHead id="value" eyebrow="The value" title="One tool, two wins" />
        <div className="grid gap-3 md:grid-cols-2">
          <ValueCard
            icon={Eye}
            who="For your advisors"
            title="Easy tracking. Insightful advising."
            points={[
              "See every student at a glance: where they stand on graduation requirements, what they have taken each semester, and who has gone quiet.",
              "Routine questions about requirements, add/drop and pass/fail are answered for you, so your time goes to the students who need a human.",
              "When a student weighs a big decision, you get a short brief and they get a link to book you.",
              "Ask the AI which of your students to check in with, give a student a task they can tick off, and keep a record of what you asked and did. Students cannot see that record, and the AI never sees their chats, journal or files.",
            ]}
          />
          <ValueCard
            icon={Zap}
            who="For your students"
            title="A productivity boost. The insights that matter, on demand."
            points={[
              "Instant: what they still need to graduate, which classes to take, add/drop and pass/fail, answered in seconds at any hour.",
              "Consistent: the same record always gives the same answer, checked against your requirements and cited to your handbook.",
              "Direct: straight to the student from their own record and your school's documents, with grades and what-ifs for classes in progress.",
            ]}
          />
        </div>
      </section>

      <section aria-labelledby="students" className="grid items-center gap-6 md:grid-cols-[1fr_1.1fr] md:gap-8">
        <div className="space-y-4">
          <SectionHead
            left
            id="students"
            eyebrow="Your students"
            title="Every student gets an advisor that knows their record"
            lede="They ask about requirements, classes, add/drop and pass/fail in plain words, at any hour, and get answers from everything your school already has. They never re-type a record, and your office never works from a second copy. Pilots start with what students bring; a school-wide connection follows once your IT team approves it."
          />
          <a href="/demo" data-reveal className={buttonVariants({ variant: "outline", className: "w-fit" })}>
            Walk through the student view
          </a>
        </div>
        <AdvisorPreview />
      </section>

      <section aria-labelledby="timeline" className="space-y-4">
        <SectionHead
          id="timeline"
          eyebrow="Progress"
          title="Every class, every semester, in one place"
          lede="Students and advisors see what has been taken, what counts toward which requirement, and what is planned next, without hunting through systems."
        />
        <SemesterTimeline />
      </section>

      <section aria-labelledby="ask" className="space-y-4">
        <h2 id="ask" data-reveal className="text-center font-heading text-2xl font-semibold tracking-tight">
          What students can ask
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Source
            icon={GraduationCap}
            title="Student records, like Workday"
            asks={["What do I still need to graduate?", "Which classes count toward my concentration?"]}
          />
          <Source
            icon={FileText}
            title="Your school's documents"
            asks={["Can I take this pass/fail?", "What is the add/drop deadline?"]}
          />
          <Source icon={BookOpen} title="Syllabi" asks={["What is the attendance policy?", "When are office hours?"]} />
          <Source
            icon={Database}
            title="Canvas and course sites"
            asks={["What is due this week?", "How am I doing in this class?"]}
          />
        </ul>
      </section>

      <section aria-labelledby="how" className="space-y-4">
        <SectionHead
          id="how"
          eyebrow="Trust"
          title="Answers your office can stand behind"
          lede="It is not a chatbot guessing. Each answer is built in three layers, and the numbers never come from the language model."
        />
        <ol className="grid gap-3 md:grid-cols-3">
          <Layer
            n={1}
            icon={Calculator}
            title="Exact checks for what is known"
            body="Requirements met and still needed, credits, GPA and deadlines are calculated from the record, not estimated. The same record always gives the same answer."
          />
          <Layer
            n={2}
            icon={LineChart}
            title="Plans for what is next"
            body="It lays out the classes a student still needs, a balanced load for next term, and a graduation timeline, and flags a student who is falling behind. Plans are labelled as plans."
          />
          <Layer
            n={3}
            icon={MessageSquareText}
            title="Plain words on top"
            body="A language model explains the result and cites the handbook or catalog behind each rule. When a decision is hard to undo, like withdrawing or changing majors, it sends the student to a human advisor."
          />
        </ol>
      </section>

      <section
        id="included"
        aria-labelledby="included-h"
        className="scroll-mt-6 space-y-5 rounded-2xl border bg-card p-5 md:p-7"
      >
        <SectionHead
          id="included-h"
          eyebrow="The pilot"
          title="What your office gets"
          lede="The pilot is free. It is small and reversible: students can start without touching your systems, and nothing is ever written back to them."
        />
        <ul className="grid gap-x-8 gap-y-5 md:grid-cols-2">
          <Item
            title="An advisor view for your office"
            body="A summary and alerts for each student, plus school-wide trends: the most common alerts and who has gone quiet."
          />
          <Item
            title="An Advisor for every student"
            body="A chat that answers from Canvas, syllabi, your documents and student records, with exact math and labelled projections."
          />
          <Item
            title="Your own sign-in and join link"
            body="School single sign-on or invite codes, with a seat limit you set. Your office sees only its own students."
          />
          <Item
            title="Your documents behind the answers"
            body="Load your handbook, policies and academic calendar. Answers cite them, so students get your rules, not a guess."
          />
          <Item
            title="Hand-offs and booking"
            body="When a student weighs a big decision, your office gets a short brief and the student gets a link to book you."
          />
          <Item
            title="Everything your IT team will ask for"
            body="An approval packet covering security, data handling and FERPA, and a setup link so IT can connect Canvas and your student information system."
          />
        </ul>
        <div data-reveal className="flex flex-wrap items-center justify-center gap-3">
          <Link href="/pilot" className={buttonVariants({ size: "lg" })}>
            Request access
          </Link>
          <span className="text-sm text-muted-foreground">We reply with a walk-through of the advisor view.</span>
        </div>
      </section>

      <footer className="space-y-1.5 border-t pt-3 text-center text-xs text-muted-foreground">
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

/** Every section opens the same way: a small bronze label, the title, then one muted line. Keeps the type steady. */
function SectionHead({
  id,
  eyebrow,
  title,
  lede,
  left,
}: {
  id: string;
  eyebrow: string;
  title: string;
  lede?: string;
  /** Left-aligned, for a head that sits beside a picture. Everything else is centered. */
  left?: boolean;
}) {
  return (
    <div data-reveal className={cn("space-y-2", !left && "mx-auto text-center")}>
      <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">{eyebrow}</p>
      <h2 id={id} className="font-heading text-3xl leading-tight font-semibold tracking-tight text-balance md:text-4xl">
        {title}
      </h2>
      {lede ? (
        <p className={cn("max-w-2xl text-lg leading-relaxed text-pretty text-foreground/70", !left && "mx-auto")}>
          {lede}
        </p>
      ) : null}
    </div>
  );
}

function ValueCard({
  icon: Icon,
  who,
  title,
  points,
}: {
  icon: React.ComponentType<{ className?: string }>;
  who: string;
  title: string;
  points: string[];
}) {
  return (
    <div data-reveal className="space-y-4 rounded-2xl border bg-card p-6">
      <div className="flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary" aria-hidden>
          <Icon className="size-5" />
        </span>
        <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{who}</span>
      </div>
      <h3 className="font-heading text-2xl leading-snug font-semibold text-balance">{title}</h3>
      <ul className="space-y-2.5 text-[15px] leading-relaxed text-muted-foreground">
        {points.map((t) => (
          <li key={t} className="flex gap-2.5">
            <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Item({ title, body }: { title: string; body: string }) {
  return (
    <li data-reveal className="flex gap-3">
      <Check className="mt-1 size-5 shrink-0 text-primary" aria-hidden />
      <div className="space-y-1">
        <h3 className="font-heading text-lg leading-snug font-semibold">{title}</h3>
        <p className="text-[15px] leading-relaxed text-muted-foreground">{body}</p>
      </div>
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
    <li data-reveal className="space-y-3 rounded-xl border bg-card p-4">
      <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary" aria-hidden>
        <Icon className="size-5" />
      </span>
      <h3 className="font-heading text-lg leading-snug font-semibold">{title}</h3>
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
    <li data-reveal className="space-y-2 rounded-xl border bg-card p-4">
      <div className="flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary" aria-hidden>
          <Icon className="size-5" />
        </span>
        <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Layer {n}</span>
      </div>
      <h3 className="font-heading text-lg leading-snug font-semibold">{title}</h3>
      <p className="text-[15px] leading-relaxed text-muted-foreground">{body}</p>
    </li>
  );
}
