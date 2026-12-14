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
import { Wordmark } from "@/shared/brand/logo";
import { cn } from "@/shared/lib/utils";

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
    alt: "A laptop showing the Advisor. A student asks: What do I still need to graduate? The Advisor answers: Six requirements left, two concentration courses, a writing-intensive course and three electives, about three semesters at a normal load. A degree plan card shows core 8 of 10, concentration 3 of 5, electives 3 of 6.",
  },
  {
    id: "mobile",
    label: "Mobile",
    icon: Smartphone,
    alt: "A phone showing the Advisor's home screen: What can I help you plan? A question box, and suggested questions: What do I still need to graduate? Which classes should I take next? What is the add/drop deadline?",
  },
] as const;

type View = (typeof VIEWS)[number]["id"];

/**
 * The welcome page's picture: the Advisor on a laptop or on a phone, one at a time, with Desktop and Mobile tabs under
 * it. Drawn with the site's own styles rather than a screenshot, so it stays sharp on every screen. Both devices sit in
 * the same fixed-shape stage, so switching never moves the page. Sizes are in em off the stage's width (cqw), so
 * everything keeps its proportions at any width. The numbers are invented: 14 of 20 requirements done.
 */
export function AdvisorPreview() {
  const [view, setView] = useState<View>("desktop");
  const current = VIEWS.find((v) => v.id === view)!;
  return (
    <div data-reveal className="space-y-3">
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
            <Wordmark />
          </div>
          <div className="flex items-center gap-[0.9em] border-b px-[1em]">
            <Menu className="size-[1.4em] text-muted-foreground" />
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
                What do I still need to graduate?
              </p>
              <div className="flex gap-[0.8em]">
                <span className="flex size-[1.9em] shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <AdvisorIcon className="size-[1.2em]" />
                </span>
                <div className="min-w-0 flex-1 space-y-[0.9em]">
                  <p>
                    <span className="font-semibold">Six requirements left.</span> Two concentration courses, a
                    writing-intensive course and three electives, about{" "}
                    <span className="font-semibold">three semesters</span> at a normal load.
                  </p>
                  <PlanCard />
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

const PLAN: [string, number, number][] = [
  ["Core", 8, 10],
  ["Concentration", 3, 5],
  ["Electives", 3, 6],
];

/** The student's degree plan, cut down: what is done and what is still needed in each group. */
function PlanCard() {
  return (
    <div className="space-y-[0.6em] rounded-[0.8em] border border-l-[0.3em] border-l-primary bg-card p-[1em]">
      <div className="flex items-baseline gap-[0.6em]">
        <span className="font-semibold">Degree plan</span>
        <span className="ml-auto text-muted-foreground">14 of 20 requirements</span>
      </div>
      {PLAN.map(([label, done, total]) => (
        <div key={label} className="flex items-center gap-[0.8em]">
          <span className="w-[8em] shrink-0">{label}</span>
          <span className="h-[0.8em] flex-1 overflow-hidden rounded-full bg-muted">
            <span className="block h-full rounded-full bg-primary/70" style={{ width: `${(done / total) * 100}%` }} />
          </span>
          <span className="w-[2.6em] text-right font-semibold tabular-nums">
            {done}/{total}
          </span>
        </div>
      ))}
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
          <Wordmark className="text-[1.1em]" />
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
            Ask about your degree…
            <span className="flex size-[2.2em] shrink-0 items-center justify-center rounded-full bg-muted">
              <ArrowUp className="size-[1.1em]" />
            </span>
          </div>
          <div className="flex flex-col items-center gap-[0.7em]">
            {[
              "What do I still need to graduate?",
              "Which classes should I take next?",
              "What is the add/drop deadline?",
            ].map((q) => (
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
