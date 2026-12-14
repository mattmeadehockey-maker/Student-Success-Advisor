"use client";

import { AlertTriangle, CalendarCheck, Check, FileText, GraduationCap, Pause, Play, UserRound } from "lucide-react";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { AdvisorIcon } from "@/shared/brand/advisor-icon";
import { Wordmark } from "@/shared/brand/logo";
import { cn } from "@/shared/lib/utils";

/** Invented sample students and counts for the pictures: never a real student. */
const STUDENTS = [
  { name: "Jordan P.", alerts: ["Behind on 2 requirements", "No plan for next term"] },
  { name: "Maya R.", alerts: ["Asked about dropping a course"] },
] as const;

const TRENDS: [string, number][] = [
  ["Behind on a requirement", 11],
  ["No plan for next term", 9],
  ["Add/drop questions this week", 6],
  ["Quiet for 3+ weeks", 4],
];

const REQUIREMENTS: [string, number, number][] = [
  ["Core requirements", 8, 10],
  ["Concentration", 3, 5],
  ["Electives", 4, 6],
];

const SCENES = [
  {
    id: "office",
    tab: "Who needs a human",
    alt: "The advising office's view of a sample school: 120 students, 22 needing a nudge, 4 quiet for three weeks. The most common alerts across all students (behind on a requirement, no plan for next term, add/drop questions), then the students who need a human first. Jordan's row opens a short brief with a link to book. All names and numbers are invented.",
  },
  {
    id: "plan",
    tab: "Requirements and classes",
    alt: "A student's degree plan: core requirements 8 of 10, concentration 3 of 5, electives 4 of 6. The Advisor lists what is still needed, suggests a next-semester load of four classes and 15 credits, and offers to send the plan to an advisor. All names and numbers are invented.",
  },
  {
    id: "rules",
    tab: "Add/drop and pass/fail",
    alt: "A student asks: Can I still drop this class? The Advisor answers from the school's handbook, cites it, explains the add/drop and pass/fail deadlines, and offers a link to book an advisor because the decision is hard to undo. All names and numbers are invented.",
  },
] as const;

const AUTO_MS = 7000;
const i = (n: number) => ({ "--i": n }) as CSSProperties;

/**
 * The welcome page's hero picture: three short scenes of what an advising office and its students use, one at a time,
 * with tabs underneath. It advances by itself unless the visitor hovers, focuses a control, presses Pause, or has asked
 * for reduced motion. All three scenes sit in one grid cell so switching never moves the page.
 */
export function HeroScenes() {
  const [active, setActive] = useState(0);
  const [held, setHeld] = useState(false);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const q = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(q.matches);
    sync();
    q.addEventListener("change", sync);
    return () => q.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (held || paused || reduced) return;
    const t = window.setTimeout(() => setActive((a) => (a + 1) % SCENES.length), AUTO_MS);
    return () => window.clearTimeout(t);
  }, [active, held, paused, reduced]);

  return (
    <figure
      data-reveal
      className="space-y-2.5"
      style={i(2)}
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <div className="@container">
        <div className="grid text-[max(8.5px,2.5cqw)] leading-snug">
          {SCENES.map((s, n) => {
            const on = n === active;
            return (
              <div
                key={s.id}
                id={`scene-${s.id}`}
                role="img"
                aria-label={s.alt}
                aria-hidden={!on}
                className={cn("col-start-1 row-start-1", !on && "invisible")}
              >
                <div
                  aria-hidden
                  className="overflow-hidden rounded-2xl border bg-background shadow-[var(--shadow-float)]"
                >
                  <div className="flex items-center gap-[0.7em] border-b bg-sidebar px-[1.2em] py-[0.8em]">
                    <Wordmark className="text-[1.15em]" />
                    <span className="text-muted-foreground">{n === 0 ? "Advising office" : "Student view"}</span>
                    <span className="ml-auto rounded-full bg-primary/10 px-[0.7em] py-[0.15em] font-medium text-primary">
                      Sample data
                    </span>
                  </div>
                  {s.id === "office" && <OfficeScene on={on} />}
                  {s.id === "plan" && <PlanScene on={on} />}
                  {s.id === "rules" && <RulesScene on={on} />}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="flex items-center justify-center gap-2">
        <div
          role="tablist"
          aria-label="What the Advisor is used for"
          className="inline-flex rounded-full border bg-card p-1"
        >
          {SCENES.map((s, n) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={n === active}
              aria-controls={`scene-${s.id}`}
              onClick={() => {
                setActive(n);
                setPaused(true);
              }}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm",
                n === active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {s.tab}
            </button>
          ))}
        </div>
        {!reduced && (
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "Play the pictures" : "Pause the pictures"}
            className="inline-flex size-8 items-center justify-center rounded-full border bg-card text-muted-foreground hover:text-foreground"
          >
            {paused ? <Play className="size-3.5" aria-hidden /> : <Pause className="size-3.5" aria-hidden />}
          </button>
        )}
      </div>
    </figure>
  );
}

/** A part of a scene that arrives when its scene becomes the visible one. */
function Part({ on, n, className, children }: { on: boolean; n: number; className?: string; children: ReactNode }) {
  return (
    <div className={cn(on && "hero-in", className)} style={i(n)}>
      {children}
    </div>
  );
}

const LABEL = "text-[0.85em] font-semibold tracking-wide text-muted-foreground uppercase";

function OfficeScene({ on }: { on: boolean }) {
  return (
    <>
      <div className="grid grid-cols-3 gap-[0.7em] p-[1.2em] pb-[0.8em]">
        {[
          ["120", "Students"],
          ["22", "Need a nudge"],
          ["4", "Quiet 3+ weeks"],
        ].map(([n, label], k) => (
          <Part key={label} on={on} n={k} className="rounded-[0.7em] border bg-card px-[0.8em] py-[0.7em]">
            <div className="font-heading text-[1.8em] leading-none font-semibold">{n}</div>
            <div className="mt-[0.3em] text-muted-foreground">{label}</div>
          </Part>
        ))}
      </div>
      <div className="space-y-[0.5em] px-[1.2em] pb-[0.9em]">
        <div className={LABEL}>Across all your students</div>
        {TRENDS.map(([label, n], k) => (
          <Part key={label} on={on} n={3 + k} className="flex items-center gap-[0.8em]">
            <span className="w-[42%] shrink-0 truncate">{label}</span>
            <span className="h-[0.8em] flex-1 overflow-hidden rounded-full bg-muted">
              <span
                className={cn("block h-full origin-left rounded-full bg-primary/70", on && "bar-in")}
                style={{ width: `${(n / 11) * 100}%`, ...i(4 + k) }}
              />
            </span>
            <span className="w-[1.6em] text-right font-semibold tabular-nums">{n}</span>
          </Part>
        ))}
      </div>
      <div className="space-y-[0.5em] border-t px-[1.2em] pt-[0.9em] pb-[1.1em]">
        <div className={LABEL}>Needs a human first</div>
        {STUDENTS.map((s, k) => (
          <Part
            key={s.name}
            on={on}
            n={7 + k}
            className="flex items-start gap-[0.8em] rounded-[0.7em] border bg-card p-[0.7em]"
          >
            <span className="flex size-[2em] shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <UserRound className="size-[1.1em]" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{s.name}</div>
              <ul className="mt-[0.3em] flex flex-wrap gap-[0.4em]">
                {s.alerts.map((a) => (
                  <li
                    key={a}
                    className="inline-flex items-center gap-[0.35em] rounded-full bg-amber-500/15 px-[0.7em] py-[0.15em] text-amber-800 dark:text-amber-300"
                  >
                    <AlertTriangle className="size-[1em]" />
                    {a}
                  </li>
                ))}
              </ul>
              {k === 0 && (
                <p
                  className={cn("mt-[0.5em] flex items-center gap-[0.6em] text-muted-foreground", on && "hero-in")}
                  style={i(10)}
                >
                  <span>Brief: 2 core courses left, asked about a withdrawal.</span>
                  <span className="inline-flex shrink-0 items-center gap-[0.3em] rounded-full bg-primary px-[0.7em] py-[0.15em] font-medium text-primary-foreground">
                    <CalendarCheck className="size-[1em]" />
                    Book
                  </span>
                </p>
              )}
            </div>
          </Part>
        ))}
      </div>
    </>
  );
}

function PlanScene({ on }: { on: boolean }) {
  return (
    <>
      <div className="space-y-[0.6em] p-[1.2em] pb-[0.9em]">
        <div className={LABEL}>Your degree plan</div>
        {REQUIREMENTS.map(([label, done, total], k) => (
          <Part key={label} on={on} n={k} className="flex items-center gap-[0.8em]">
            <span className="w-[34%] shrink-0 truncate">{label}</span>
            <span className="h-[0.8em] flex-1 overflow-hidden rounded-full bg-muted">
              <span
                className={cn("block h-full origin-left rounded-full bg-primary/70", on && "bar-in")}
                style={{ width: `${(done / total) * 100}%`, ...i(1 + k) }}
              />
            </span>
            <span className="w-[3em] text-right font-semibold tabular-nums">
              {done}/{total}
            </span>
          </Part>
        ))}
      </div>
      <div className="space-y-[0.5em] border-t px-[1.2em] pt-[0.9em] pb-[0.9em]">
        <div className={LABEL}>Still needed</div>
        {["Two concentration courses", "One writing-intensive course", "Two free electives"].map((t, k) => (
          <Part
            key={t}
            on={on}
            n={4 + k}
            className="flex items-center gap-[0.6em] rounded-[0.7em] border bg-card p-[0.7em]"
          >
            <GraduationCap className="size-[1.2em] shrink-0 text-primary" />
            {t}
          </Part>
        ))}
      </div>
      <Part on={on} n={7} className="mx-[1.2em] mb-[1.2em] flex gap-[0.7em] rounded-[0.9em] border bg-card p-[0.9em]">
        <span className="flex size-[1.8em] shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <AdvisorIcon className="size-[1.1em]" />
        </span>
        <p>
          <span className="font-semibold">A balanced next semester:</span> four classes, 15 credits, with one of each
          still needed. Want me to send this plan to your advisor?
        </p>
      </Part>
    </>
  );
}

function RulesScene({ on }: { on: boolean }) {
  return (
    <div className="space-y-[0.8em] p-[1.2em]">
      <Part on={on} n={0} className="ml-auto w-fit rounded-[0.9em] rounded-br-[0.3em] bg-muted px-[0.9em] py-[0.5em]">
        Can I still drop this class, or take it pass/fail?
      </Part>
      <Part on={on} n={2} className="flex gap-[0.7em]">
        <span className="flex size-[1.8em] shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <AdvisorIcon className="size-[1.1em]" />
        </span>
        <div className="space-y-[0.6em]">
          <p>
            <span className="font-semibold">Drop with no record until the end of week 2.</span> Pass/fail is open for
            one elective a semester until the end of week 3, and it counts toward graduation but not your GPA.
          </p>
          <span className="inline-flex items-center gap-[0.4em] rounded-full border bg-card px-[0.8em] py-[0.25em] text-muted-foreground">
            <FileText className="size-[1em]" />
            Academic policies, your school&apos;s handbook
          </span>
        </div>
      </Part>
      <Part
        on={on}
        n={4}
        className="flex items-start gap-[0.7em] rounded-[0.9em] border border-primary/30 bg-primary/5 p-[0.9em]"
      >
        <Check className="mt-[0.15em] size-[1.2em] shrink-0 text-primary" />
        <p>
          <span className="font-semibold">Hard to undo? Talk to a person.</span> The Advisor sends a short brief to your
          advising office and a link to book a time.
        </p>
      </Part>
    </div>
  );
}
