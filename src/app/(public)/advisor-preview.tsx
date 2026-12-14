"use client";

import { ArrowUp, Info, Laptop as LaptopIcon, Menu, Smartphone } from "lucide-react";
import {
  BellRinging,
  BookBookmark,
  CalendarDots,
  ChalkboardTeacher,
  FolderOpen,
  NotePencil,
  SlidersHorizontal,
} from "@phosphor-icons/react/dist/ssr";
import type { IconProps } from "@phosphor-icons/react";
import { AdvisorIcon } from "@/shared/brand/advisor-icon";
import { useState, type ComponentType } from "react";
import { Logo } from "@/shared/brand/logo";
import { cn } from "@/shared/lib/utils";

/** CHEM 201's colour in the demo, so the picture matches what the demo shows. */
const CHEM = "#a7463c";

/** The real menu: the main five, a line, then Settings and Notifications. */
const MENU: [ComponentType<IconProps>, string][] = [
  [ChalkboardTeacher, "Advisor"],
  [BookBookmark, "Gradebook"],
  [CalendarDots, "Calendar"],
  [NotePencil, "Journal"],
  [FolderOpen, "Files"],
  [SlidersHorizontal, "Settings"],
  [BellRinging, "Notifications"],
];
/** The line goes above this entry. */
const LINE_BEFORE = "Settings";

const VIEWS = [
  {
    id: "desktop",
    label: "Desktop",
    icon: LaptopIcon,
    alt: "A laptop showing the Advisor. A student asks: Can I still get a B in CHEM 201? The Advisor answers: Yes, but it's tight. You need about 88% on the three things left, and the final is 25% of your grade. A chart shows the grade at 79% today and the path up to the B line at 83% by the final.",
  },
  {
    id: "mobile",
    label: "Mobile",
    icon: Smartphone,
    alt: "A phone showing the Advisor's home screen: Which course is on your mind? A question box, and suggested questions: Can I still get a B in CHEM 201? What's due this week? Am I on track for cum laude?",
  },
] as const;

type View = (typeof VIEWS)[number]["id"];

/**
 * The welcome page's picture: the Advisor on a laptop or on a phone, one at a time, with Desktop and Mobile tabs under
 * it. Drawn with the site's own styles rather than a screenshot, so it stays sharp on every screen. Both devices sit in
 * the same fixed-shape stage, so switching never moves the page. Sizes are in em off the stage's width (cqw), so
 * everything keeps its proportions at any width. The numbers are the demo student's: CHEM 201 at 79%, 88% needed on
 * what's left for a B, the final worth 25%.
 */
export function AdvisorPreview() {
  const [view, setView] = useState<View>("desktop");
  const current = VIEWS.find((v) => v.id === view)!;
  return (
    <div className="space-y-3">
      <div
        id="advisor-preview"
        role="img"
        aria-label={current.alt}
        className={cn(
          "relative flex items-center justify-center",
          view === "desktop" ? "@container aspect-[16/11]" : "aspect-[4/5] [container-type:size] md:aspect-[16/11]",
        )}
      >
        {view === "desktop" ? <Laptop /> : <Phone />}
      </div>
      <div className="flex flex-col items-center gap-1.5">
        <div role="tablist" aria-label="Show the Advisor on" className="inline-flex rounded-full border bg-card p-1">
          {VIEWS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={view === id}
              aria-controls="advisor-preview"
              onClick={() => setView(id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
                view === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Works on desktop and mobile. A sample conversation with a demo student.
        </p>
      </div>
    </div>
  );
}

function Laptop() {
  return (
    <div aria-hidden className="w-full text-[max(5.5px,1.55cqw)] leading-snug">
      {/* Lid */}
      <div className="rounded-t-[1.4em] bg-neutral-900 p-[0.7em] pb-[0.9em] shadow-[var(--shadow-float)] ring-1 ring-black/10">
        {/* The site on one grid: a top row (logo and name over the menu, the page title beside it) of one height and
            one rule, then the menu and the page. */}
        <div className="grid aspect-[16/10] grid-cols-[17em_1fr] grid-rows-[3em_1fr] overflow-hidden rounded-[0.4em] bg-background">
          <div className="flex items-center gap-[0.6em] border-r border-b bg-sidebar px-[1em]">
            <Logo size="2em" decorative />
            <span className="font-semibold whitespace-nowrap">Student Success Advisor</span>
          </div>
          <div className="flex items-center gap-[0.9em] border-b px-[1em]">
            <Menu className="size-[1.4em] text-muted-foreground" />
            <Logo size="2em" decorative />
          </div>

          <div className="flex flex-col gap-[0.25em] border-r bg-sidebar p-[0.8em]">
            {MENU.map(([Icon, label], i) => (
              <div key={label} className="contents">
                {label === LINE_BEFORE && <span className="my-[0.4em] h-px bg-border" />}
                <span
                  className={
                    i === 0
                      ? "flex items-center gap-[0.6em] rounded-[0.5em] bg-accent px-[0.6em] py-[0.45em] font-medium"
                      : "flex items-center gap-[0.6em] px-[0.6em] py-[0.45em] text-muted-foreground"
                  }
                >
                  <Icon
                    weight="duotone"
                    className={i === 0 ? "size-[1.4em] shrink-0 text-primary" : "size-[1.4em] shrink-0"}
                  />
                  {label}
                </span>
              </div>
            ))}
          </div>

          {/* The Advisor: one centered column, the question box straight under the answer */}
          <div className="flex min-h-0 items-center justify-center px-[2em]">
            <div className="flex w-full max-w-[33em] flex-col gap-[1.1em]">
              <p className="ml-auto w-fit rounded-[1em] rounded-br-[0.3em] bg-muted px-[1em] py-[0.5em]">
                Can I still get a B in CHEM 201?
              </p>
              <div className="flex gap-[0.8em]">
                <span className="flex size-[1.9em] shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <AdvisorIcon className="size-[1.2em]" />
                </span>
                <div className="min-w-0 flex-1 space-y-[0.9em]">
                  <p>
                    <span className="font-semibold">Yes, but it&apos;s tight.</span> You need about{" "}
                    <span className="font-semibold">88%</span> on the three things left, and the final is{" "}
                    <span className="font-semibold">25%</span> of your grade.
                  </p>
                  <PathCard />
                </div>
              </div>
              <div className="flex items-center justify-between rounded-full border bg-card py-[0.4em] pr-[0.4em] pl-[1.1em] text-muted-foreground">
                Ask a follow-up…
                <span className="flex size-[1.9em] items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <ArrowUp className="size-[1em]" />
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
      {/* Base */}
      <div className="relative -mx-[3%] h-[1em] rounded-b-[0.8em] bg-gradient-to-b from-neutral-300 to-neutral-400 dark:from-neutral-600 dark:to-neutral-700">
        <span className="absolute top-0 left-1/2 h-[0.4em] w-[14%] -translate-x-1/2 rounded-b-[0.4em] bg-neutral-400/80 dark:bg-neutral-800" />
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
    <div className="rounded-[0.8em] border border-l-[0.3em] bg-card p-[1em]" style={{ borderLeftColor: CHEM }}>
      <div className="flex flex-wrap items-baseline gap-x-[0.6em] gap-y-[0.2em]">
        <span className="font-semibold">CHEM 201</span>
        <span className="font-heading text-[1.5em] leading-none font-semibold">C+</span>
        <span className="text-muted-foreground tabular-nums">79.0%</span>
        <span className="rounded-full bg-red-500/10 px-[0.5em] font-medium text-red-700 dark:text-red-400">
          At risk
        </span>
        <span className="ml-auto text-muted-foreground">Path to B</span>
      </div>
      <svg viewBox="0 0 300 84" className="mt-[0.6em] block w-full" fill="none">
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
        <line x1={lastX} x2={lastX} y1="4" y2="80" stroke="var(--foreground)" strokeOpacity="0.2" />
        <text x={lastX - 4} y="80" fontSize="8.5" textAnchor="end" fill="var(--muted-foreground)">
          Today 79%
        </text>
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

/** The Advisor's home screen on a phone, as a student sees it before asking anything. Fills the stage's height. */
function Phone() {
  return (
    <div
      aria-hidden
      className="aspect-[9/19] h-full rounded-[2.4em] bg-neutral-900 p-[0.5em] text-[max(5px,2.1cqh)] leading-snug shadow-[var(--shadow-float)] ring-1 ring-black/10"
    >
      <div className="flex h-full w-full flex-col overflow-hidden rounded-[2em] bg-background">
        <div className="mx-auto mt-[0.8em] h-[1.8em] w-[35%] shrink-0 rounded-full bg-neutral-900" />
        <div className="flex items-center gap-[0.7em] border-b px-[1.3em] py-[0.9em] font-semibold">
          <Menu className="size-[1.3em] shrink-0 text-muted-foreground" />
          <Logo size="2em" decorative />
          <span className="text-[1.1em] whitespace-nowrap">Student Success Advisor</span>
        </div>
        <div className="flex flex-1 flex-col justify-center gap-[1.6em] px-[1.2em] text-center">
          <div className="space-y-[0.6em]">
            <span className="inline-flex items-center gap-[0.4em] rounded-full bg-primary/10 px-[0.8em] py-[0.25em] font-medium text-primary">
              <AdvisorIcon className="size-[1.2em]" />
              Advisor
            </span>
            <p className="font-heading text-[2em] leading-tight font-semibold">Which course is on your mind?</p>
          </div>
          <div className="flex items-center justify-between rounded-[1.4em] border bg-card py-[0.6em] pr-[0.6em] pl-[1.2em] text-left text-muted-foreground">
            Ask about your grades…
            <span className="flex size-[2.2em] shrink-0 items-center justify-center rounded-full bg-muted">
              <ArrowUp className="size-[1.1em]" />
            </span>
          </div>
          <div className="flex flex-col items-center gap-[0.7em]">
            {["Can I still get a B in CHEM 201?", "What's due this week?", "Am I on track for cum laude?"].map((q) => (
              <span
                key={q}
                className="flex items-center gap-[0.5em] rounded-full border bg-card px-[0.9em] py-[0.5em] whitespace-nowrap"
              >
                <AdvisorIcon className="size-[1.2em] shrink-0 text-primary" />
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
