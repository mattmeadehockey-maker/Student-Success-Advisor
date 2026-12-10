import {
  ArrowUp,
  Bell,
  BookOpenCheck,
  CalendarDays,
  GraduationCap,
  NotebookPen,
  Settings,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

/** CHEM 201's colour in the demo, so the picture matches what the demo shows. */
const CHEM = "#a7463c";

const MENU: [LucideIcon, string][] = [
  [Sparkles, "Advisor"],
  [CalendarDays, "Calendar"],
  [BookOpenCheck, "Gradebook"],
  [NotebookPen, "Journal"],
  [Bell, "Notifications"],
  [Settings, "Settings"],
];

const ALT =
  "A laptop and a phone showing the Advisor. A student asks: Can I still get a B in CHEM 201? The Advisor answers: Yes, but it's tight. You need about 88% on the three things left. The final is 25% of your grade, so that's where the B is won.";

/**
 * The welcome page's picture: a laptop showing the site (menu and the Advisor answering a worried student), with a
 * small phone in front showing the same chat. Drawn with the site's own styles rather than a screenshot, so it stays
 * sharp on every screen. The numbers are the demo student's (CHEM 201 at 79%, 88% needed on what's left for a B, the
 * final worth 25%); a caption under it says it's a sample. Read out once, as text, through its label.
 */
export function AdvisorPreview() {
  return (
    // Room on the right and below for the phone, which sits over the laptop's empty corner, never over the chat.
    <div role="img" aria-label={ALT} className="@container relative pr-[14%] pb-[6%]">
      <Laptop />
      <div className="absolute right-0 bottom-0 w-[27%]">
        <Phone />
      </div>
    </div>
  );
}

function Laptop() {
  return (
    <div aria-hidden>
      {/* Lid */}
      <div className="rounded-t-2xl bg-neutral-900 p-[1.6%] pb-[2%] shadow-[var(--shadow-float)] ring-1 ring-black/10">
        <div className="flex aspect-[16/10] overflow-hidden rounded-md bg-background text-[max(6px,2.3cqw)] leading-snug">
          {/* The site's menu */}
          <div className="flex w-[24%] shrink-0 flex-col gap-[0.35em] border-r bg-sidebar p-[0.9em]">
            <div className="mb-[0.6em] flex items-center gap-[0.5em] font-semibold">
              <span className="flex size-[1.9em] items-center justify-center rounded-md bg-rail text-rail-foreground">
                <GraduationCap className="size-[1.2em]" />
              </span>
              <span className="truncate">Student Success</span>
            </div>
            {MENU.map(([Icon, label], i) => (
              <span
                key={label}
                className={
                  i === 0
                    ? "flex items-center gap-[0.5em] rounded-md bg-accent px-[0.5em] py-[0.35em] font-medium"
                    : "flex items-center gap-[0.5em] px-[0.5em] py-[0.35em] text-muted-foreground"
                }
              >
                <Icon className="size-[1.15em] shrink-0" />
                <span className="truncate">{label}</span>
              </span>
            ))}
          </div>

          {/* The Advisor, kept to the left two-thirds so the phone in front never covers it */}
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex items-center gap-[0.5em] border-b px-[1.2em] py-[0.7em] font-semibold">
              <Sparkles className="size-[1.1em] text-primary" />
              Advisor
            </div>
            <div className="flex flex-1 flex-col gap-[0.8em] py-[1em] pr-[22%] pl-[1.4em]">
              <p className="ml-auto w-fit rounded-[1em] rounded-br-[0.3em] bg-muted px-[0.9em] py-[0.45em]">
                Can I still get a B in CHEM 201?
              </p>
              <div className="flex gap-[0.6em]">
                <span className="flex size-[1.8em] shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Sparkles className="size-[1em]" />
                </span>
                <div className="min-w-0 space-y-[0.6em]">
                  <p>
                    <span className="font-semibold">Yes, but it&apos;s tight.</span> You need about{" "}
                    <span className="font-semibold">88%</span> on the three things left.
                  </p>
                  <CourseCard />
                  <p>
                    The final is <span className="font-semibold">25%</span> of your grade, so that&apos;s where the B is
                    won. Start reviewing this week.
                  </p>
                  <div className="flex flex-wrap gap-[0.4em]">
                    {["What if I get 90% on the final?", "Make me a study plan"].map((chip) => (
                      <span key={chip} className="rounded-full border bg-card px-[0.8em] py-[0.25em]">
                        {chip}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              <div className="mt-auto flex items-center justify-between rounded-full border bg-card py-[0.35em] pr-[0.35em] pl-[1em] text-muted-foreground">
                Ask about your grades…
                <span className="flex size-[1.8em] items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <ArrowUp className="size-[1em]" />
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
      {/* Base */}
      <div className="relative -mx-[4%] h-[0.9em] rounded-b-xl bg-gradient-to-b from-neutral-300 to-neutral-400 text-[max(6px,2.3cqw)] dark:from-neutral-600 dark:to-neutral-700">
        <span className="absolute top-0 left-1/2 h-[0.35em] w-[14%] -translate-x-1/2 rounded-b-md bg-neutral-400/80 dark:bg-neutral-800" />
      </div>
    </div>
  );
}

function CourseCard() {
  return (
    <div
      className="max-w-[22em] rounded-[0.8em] border border-l-[0.3em] bg-card p-[0.8em]"
      style={{ borderLeftColor: CHEM }}
    >
      <div className="flex items-start justify-between gap-[0.5em]">
        <div>
          <div className="font-semibold">CHEM 201</div>
          <div className="text-muted-foreground">Organic Chemistry I</div>
        </div>
        <svg viewBox="0 0 60 20" className="h-[1.6em] w-[4.5em]" fill="none">
          <polyline
            points="0,16 8,6 16,6 24,7 32,6 40,7 48,11 56,9 60,10"
            stroke={CHEM}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <circle cx="60" cy="10" r="1.8" fill={CHEM} />
        </svg>
      </div>
      <div className="mt-[0.3em] flex items-baseline gap-[0.5em]">
        <span className="font-heading text-[2em] leading-none font-semibold">C+</span>
        <span className="text-muted-foreground tabular-nums">79.0%</span>
      </div>
      <div className="mt-[0.4em] flex items-center gap-[0.5em] whitespace-nowrap">
        <span className="text-muted-foreground">Goal B</span>
        <span className="rounded-full bg-red-500/10 px-[0.5em] font-medium text-red-700 dark:text-red-400">
          At risk
        </span>
        <span className="text-muted-foreground">· needs 88% on what&apos;s left</span>
      </div>
    </div>
  );
}

/** The same chat, smaller, on a phone. */
function Phone() {
  return (
    <div
      aria-hidden
      className="rounded-[1.6em] bg-neutral-900 p-[0.35em] text-[max(3.5px,1.25cqw)] leading-snug shadow-[var(--shadow-float)] ring-1 ring-black/10"
    >
      <div className="flex aspect-[9/19] flex-col overflow-hidden rounded-[1.3em] bg-background">
        <div className="mx-auto mt-[0.6em] h-[1.4em] w-[35%] rounded-full bg-neutral-900" />
        <div className="flex items-center gap-[0.5em] border-b px-[1.2em] py-[0.8em] text-[1.3em] font-semibold">
          <Sparkles className="size-[1em] text-primary" />
          Advisor
        </div>
        <div className="flex flex-1 flex-col gap-[1em] p-[1.1em] text-[1.15em]">
          <p className="ml-auto w-fit rounded-[1em] bg-muted px-[0.9em] py-[0.5em]">Can I still get a B in CHEM 201?</p>
          <p>
            <span className="font-semibold">Yes, but it&apos;s tight.</span> You need about{" "}
            <span className="font-semibold">88%</span> on the three things left.
          </p>
          <div className="rounded-[0.8em] border border-l-[0.35em] bg-card p-[0.7em]" style={{ borderLeftColor: CHEM }}>
            <div className="font-semibold">CHEM 201</div>
            <div className="flex items-baseline gap-[0.4em]">
              <span className="text-[1.8em] font-semibold">C+</span>
              <span className="text-muted-foreground">79.0%</span>
            </div>
            <span className="rounded-full bg-red-500/10 px-[0.5em] text-red-700 dark:text-red-400">At risk</span>
          </div>
          <p>
            The final is <span className="font-semibold">25%</span> of your grade.
          </p>
          <div className="mt-auto rounded-full border bg-card px-[0.9em] py-[0.5em] text-muted-foreground">
            Ask about your grades…
          </div>
        </div>
      </div>
    </div>
  );
}
