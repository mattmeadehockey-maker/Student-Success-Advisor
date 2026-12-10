import {
  ArrowUp,
  Bell,
  BookOpenCheck,
  CalendarDays,
  GraduationCap,
  Info,
  Menu,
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
  "A laptop and a phone showing the Advisor. On the laptop a student asks: Can I still get a B in CHEM 201? The Advisor answers: Yes, but it's tight. You need about 88% on the three things left, and the final is 25% of your grade. A chart shows the grade at 79% today and the path up to the B line at 83% by the final. The phone shows the Advisor's home screen with suggested questions.";

/**
 * The welcome page's picture: a laptop showing the site (menu and the Advisor answering a worried student, with the
 * course's path-to-goal chart) and, beside it, a phone on the Advisor's home screen. Drawn with the site's own styles
 * rather than a screenshot, so it stays sharp on every screen. Sizes are in em off the picture's own width (cqw), so
 * everything keeps its proportions and nothing is cut off at any width. The numbers are the demo student's: CHEM 201 at
 * 79%, 88% needed on what's left for a B, the final worth 25%. A caption under it says it's a sample.
 */
export function AdvisorPreview() {
  return (
    // The phone stands in a strip on the right that the laptop's chat leaves empty, so it never covers any words.
    <div role="img" aria-label={ALT} className="@container relative pr-[19%] pb-[3%]">
      <Laptop />
      <div className="absolute right-0 bottom-0 w-[23%]">
        <Phone />
      </div>
    </div>
  );
}

function Laptop() {
  return (
    <div aria-hidden className="text-[max(5px,1.75cqw)] leading-snug">
      {/* Lid */}
      <div className="rounded-t-[1.4em] bg-neutral-900 p-[0.7em] pb-[0.9em] shadow-[var(--shadow-float)] ring-1 ring-black/10">
        <div className="flex aspect-[16/10] overflow-hidden rounded-[0.4em] bg-background">
          {/* The site's menu */}
          <div className="flex w-[12em] shrink-0 flex-col gap-[0.2em] border-r bg-sidebar p-[0.8em]">
            <div className="mb-[0.7em] flex items-center gap-[0.5em] font-semibold">
              <span className="flex size-[2em] shrink-0 items-center justify-center rounded-[0.4em] bg-rail text-rail-foreground">
                <GraduationCap className="size-[1.25em]" />
              </span>
              <span className="leading-tight">Student Success Advisor</span>
            </div>
            {MENU.map(([Icon, label], i) => (
              <span
                key={label}
                className={
                  i === 0
                    ? "flex items-center gap-[0.55em] rounded-[0.4em] bg-accent px-[0.55em] py-[0.4em] font-medium"
                    : "flex items-center gap-[0.55em] px-[0.55em] py-[0.4em] text-muted-foreground"
                }
              >
                <Icon className="size-[1.15em] shrink-0" />
                {label}
              </span>
            ))}
          </div>

          {/* The Advisor, with an empty strip on the right where the phone stands */}
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex items-center gap-[0.5em] border-b px-[1.2em] py-[0.65em] font-semibold">
              <Sparkles className="size-[1.1em] text-primary" />
              Advisor
            </div>
            <div className="flex min-h-0 flex-1 flex-col gap-[0.75em] py-[0.9em] pr-[4.5em] pl-[1.2em]">
              <p className="ml-auto w-fit rounded-[1em] rounded-br-[0.3em] bg-muted px-[0.9em] py-[0.45em]">
                Can I still get a B in CHEM 201?
              </p>
              <div className="flex gap-[0.6em]">
                <span className="flex size-[1.8em] shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Sparkles className="size-[1em]" />
                </span>
                <div className="min-w-0 flex-1 space-y-[0.6em]">
                  <p>
                    <span className="font-semibold">Yes, but it&apos;s tight.</span> You need about{" "}
                    <span className="font-semibold">88%</span> on the three things left, and the final is{" "}
                    <span className="font-semibold">25%</span> of your grade.
                  </p>
                  <PathCard />
                </div>
              </div>
              <div className="mt-auto flex items-center justify-between rounded-full border bg-card py-[0.35em] pr-[0.35em] pl-[1em] text-muted-foreground">
                Ask a follow-up…
                <span className="flex size-[1.8em] items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <ArrowUp className="size-[1em]" />
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
      {/* Base */}
      <div className="relative -mx-[3%] h-[0.9em] rounded-b-[0.8em] bg-gradient-to-b from-neutral-300 to-neutral-400 dark:from-neutral-600 dark:to-neutral-700">
        <span className="absolute top-0 left-1/2 h-[0.35em] w-[14%] -translate-x-1/2 rounded-b-[0.4em] bg-neutral-400/80 dark:bg-neutral-800" />
      </div>
    </div>
  );
}

/** Percent (70 to 90) to a height on the chart below (viewBox 0 0 300 84). */
const y = (pct: number) => 74 - (pct - 70) * 3.3;

/** CHEM 201's card from the course page, cut down: grade, goal and the path to it. */
function PathCard() {
  const history: [number, number][] = [
    [0, 75],
    [22, 80],
    [44, 80],
    [66, 79.5],
    [88, 80],
    [110, 79.6],
    [132, 79.4],
    [154, 78.8],
    [176, 79.2],
    [196, 79],
  ];
  const line = history.map(([x, p]) => `${x},${y(p)}`).join(" ");
  const [lastX, lastP] = history[history.length - 1];
  return (
    <div className="rounded-[0.8em] border border-l-[0.3em] bg-card p-[0.75em]" style={{ borderLeftColor: CHEM }}>
      <div className="flex flex-wrap items-baseline gap-x-[0.5em] gap-y-[0.2em]">
        <span className="font-semibold">CHEM 201</span>
        <span className="font-heading text-[1.5em] leading-none font-semibold">C+</span>
        <span className="text-muted-foreground tabular-nums">79.0%</span>
        <span className="rounded-full bg-red-500/10 px-[0.5em] font-medium text-red-700 dark:text-red-400">
          At risk
        </span>
        <span className="ml-auto text-muted-foreground">Path to B</span>
      </div>
      <svg viewBox="0 0 300 84" className="mt-[0.4em] block w-full" fill="none">
        {/* The B zone and its line */}
        <rect x="0" y="0" width="300" height={y(83)} fill="var(--color-emerald-500)" fillOpacity="0.09" />
        <line
          x1="0"
          x2="300"
          y1={y(83)}
          y2={y(83)}
          stroke="var(--foreground)"
          strokeOpacity="0.5"
          strokeDasharray="4 3"
        />
        <text x="4" y={y(83) - 4} fontSize="8.5" fill="var(--foreground)">
          Goal B · 83%
        </text>
        {/* Today */}
        <line x1={lastX} x2={lastX} y1="4" y2="80" stroke="var(--foreground)" strokeOpacity="0.2" />
        <text x={lastX - 4} y="80" fontSize="8.5" textAnchor="end" fill="var(--muted-foreground)">
          Today 79%
        </text>
        {/* The grade so far, and the path to the goal by the final */}
        <polyline points={line} stroke={CHEM} strokeWidth="2" strokeLinejoin="round" />
        <circle cx={lastX} cy={y(lastP)} r="3" fill={CHEM} />
        <line
          x1={lastX}
          y1={y(lastP)}
          x2="290"
          y2={y(83)}
          stroke="var(--primary)"
          strokeWidth="2"
          strokeDasharray="2 3"
          strokeLinecap="round"
        />
        <circle cx="290" cy={y(83)} r="3" fill="var(--primary)" />
        <text x="296" y={y(83) - 7} fontSize="8.5" textAnchor="end" fill="var(--foreground)">
          Final · 25%
        </text>
      </svg>
    </div>
  );
}

/** The Advisor's home screen on a phone, as a student sees it before asking anything. */
function Phone() {
  return (
    <div
      aria-hidden
      className="rounded-[2.4em] bg-neutral-900 p-[0.5em] text-[max(3px,1.05cqw)] leading-snug shadow-[var(--shadow-float)] ring-1 ring-black/10"
    >
      <div className="flex aspect-[9/19] flex-col overflow-hidden rounded-[2em] bg-background">
        <div className="mx-auto mt-[0.8em] h-[1.8em] w-[35%] shrink-0 rounded-full bg-neutral-900" />
        <div className="flex items-center gap-[0.8em] border-b px-[1.5em] py-[1em] text-[1.3em] font-semibold">
          <Menu className="size-[1.1em] text-muted-foreground" />
          Advisor
        </div>
        <div className="flex flex-1 flex-col justify-center gap-[1.4em] px-[1.6em] text-center">
          <p className="font-heading text-[2.2em] leading-tight font-semibold">Which course is on your mind?</p>
          <div className="flex items-center justify-between rounded-[1.4em] border bg-card py-[0.6em] pr-[0.6em] pl-[1.2em] text-left text-muted-foreground">
            Ask anything about your grades…
            <span className="flex size-[2.2em] shrink-0 items-center justify-center rounded-full bg-muted">
              <ArrowUp className="size-[1.1em]" />
            </span>
          </div>
          <div className="flex flex-col items-center gap-[0.6em]">
            {["Can I still get a B in CHEM 201?", "What's due this week?", "Am I on track for cum laude?"].map((q) => (
              <span key={q} className="flex items-center gap-[0.5em] rounded-full border bg-card px-[1em] py-[0.45em]">
                <Sparkles className="size-[1em] shrink-0 text-primary" />
                {q}
              </span>
            ))}
          </div>
          <span className="flex items-center justify-center gap-[0.4em] text-muted-foreground">
            <Info className="size-[1em]" />
            What can I ask?
          </span>
        </div>
      </div>
    </div>
  );
}
