import { cn } from "@/shared/lib/utils";

type Kind = "core" | "concentration" | "elective";

/** Invented sample terms for the picture: never a real student. */
const TERMS: { name: string; state: "done" | "now" | "plan"; courses: [string, Kind][] }[] = [
  {
    name: "Fall 2025",
    state: "done",
    courses: [
      ["Writing Seminar", "core"],
      ["Intro to Business", "core"],
      ["Calculus I", "core"],
      ["Art History", "elective"],
    ],
  },
  {
    name: "Spring 2026",
    state: "done",
    courses: [
      ["Microeconomics", "core"],
      ["Accounting I", "core"],
      ["Data Analysis I", "concentration"],
      ["Psychology", "elective"],
    ],
  },
  {
    name: "Fall 2026",
    state: "now",
    courses: [
      ["Marketing", "core"],
      ["Data Analysis II", "concentration"],
      ["Organic Chemistry", "elective"],
      ["World History", "elective"],
    ],
  },
  {
    name: "Spring 2027",
    state: "plan",
    courses: [
      ["Statistics", "core"],
      ["Machine Learning", "concentration"],
      ["Writing-intensive elective", "elective"],
      ["Free elective", "elective"],
    ],
  },
];

const TAGS: Record<Kind, { label: string; dot: string }> = {
  core: { label: "Core", dot: "bg-primary" },
  concentration: { label: "Concentration", dot: "bg-amber-500" },
  elective: { label: "Elective", dot: "bg-muted-foreground/50" },
};

const STATE_LABEL = { done: "Completed", now: "This semester", plan: "Planned" } as const;

const ALT =
  "A student's classes by semester, with the requirement each counts toward: Fall 2025 and Spring 2026 completed, Fall 2026 in progress, Spring 2027 planned. 45 of 120 credits toward the degree. All names and numbers are invented.";

/**
 * All of a student's classes in one place: term by term, each course tagged with what it counts toward. The same
 * grid the advising office sees for one student. Drawn with the site's own styles; invented sample data.
 */
export function SemesterTimeline() {
  return (
    <figure data-reveal className="space-y-2.5">
      <div role="img" aria-label={ALT} className="@container">
        <div
          aria-hidden
          className="rounded-2xl border bg-background p-4 text-[max(10px,1.5cqw)] shadow-[var(--shadow-float)]"
        >
          <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-semibold">Jordan P. · Business, concentration in Data Analytics</span>
            <span className="ml-auto flex flex-wrap items-center gap-3 text-muted-foreground">
              {Object.values(TAGS).map((t) => (
                <span key={t.label} className="inline-flex items-center gap-1.5">
                  <span className={cn("size-2 rounded-full", t.dot)} />
                  {t.label}
                </span>
              ))}
            </span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {TERMS.map((t) => (
              <div
                key={t.name}
                className={cn(
                  "space-y-1.5 rounded-xl border p-2.5",
                  t.state === "now" && "border-primary/60 bg-primary/5",
                  t.state === "plan" && "border-dashed",
                )}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold">{t.name}</span>
                  <span className="text-[0.85em] tracking-wide text-muted-foreground uppercase">
                    {STATE_LABEL[t.state]}
                  </span>
                </div>
                <ul className="space-y-1">
                  {t.courses.map(([name, kind]) => (
                    <li key={name} className="flex items-center gap-2 rounded-lg bg-muted px-2 py-1.5">
                      <span className={cn("size-2 shrink-0 rounded-full", TAGS[kind].dot)} />
                      <span className="min-w-0 truncate">{name}</span>
                    </li>
                  ))}
                </ul>
                <div className="text-muted-foreground">15 credits</div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-3">
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
              <span className="block h-full w-[38%] rounded-full bg-primary/70" />
            </span>
            <span className="font-semibold tabular-nums">45 of 120 credits</span>
          </div>
        </div>
      </div>
      <figcaption className="text-center text-xs text-muted-foreground">
        Every class a student has taken or planned, by semester. Students see their own; your advisors see the same view
        for each student. Sample data.
      </figcaption>
    </figure>
  );
}
