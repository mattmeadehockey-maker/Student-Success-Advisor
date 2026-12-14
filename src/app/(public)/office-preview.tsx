import { AlertTriangle, UserRound } from "lucide-react";
import { AdvisorIcon } from "@/shared/brand/advisor-icon";
import { Wordmark } from "@/shared/brand/logo";

/** Sample students and counts for the picture: invented, never a real student. */
const STUDENTS = [
  { name: "Jordan P.", alerts: ["CHEM 201 fell 6 points", "4 missing assignments"] },
  { name: "Maya R.", alerts: ["A course is below her own goal"] },
] as const;

/** The school-wide trends: the most common alerts and how many students have each. */
const TRENDS: [string, number][] = [
  ["Course below the student's goal", 11],
  ["Missing assignments", 9],
  ["Grade dropped 5+ points", 6],
  ["Quiet for 3+ weeks", 4],
];

const TILES = ["Students", "With alerts", "Quiet 3+ weeks"];

const ALT =
  "Sample of what an advising office and its students see. The office view shows 120 students with 22 alerts, the most common alerts across all students (a course below goal, missing assignments, grade drops, students gone quiet) and the students who need a human first. Overlapping it, a student asks the Advisor Can I still get a B in CHEM 201, and it answers Yes, but it's tight, you need about 88 percent on what is left. All names and numbers are invented.";

/**
 * The hero picture: the advising office's view (macro trends across all students, then who needs a human first) with
 * the student's side of the tool overlapping it. Drawn with the site's own styles, so it stays sharp and themed. Sizes
 * are in em off the container's width so it scales as one piece.
 */
export function OfficePreview() {
  return (
    <figure data-reveal className="space-y-3" style={{ "--i": 2 } as React.CSSProperties}>
      <div role="img" aria-label={ALT} className="@container pb-[2em]">
        <div aria-hidden className="relative text-[max(8.5px,2.5cqw)] leading-snug">
          <div className="overflow-hidden rounded-2xl border bg-background shadow-[var(--shadow-float)]">
            <div className="flex items-center gap-[0.7em] border-b bg-sidebar px-[1.2em] py-[0.8em]">
              <Wordmark className="text-[1.15em]" />
              <span className="text-muted-foreground">Advising office</span>
              <span className="ml-auto rounded-full bg-primary/10 px-[0.7em] py-[0.15em] font-medium text-primary">
                Sample data
              </span>
            </div>
            <div className="grid grid-cols-3 gap-[0.7em] p-[1.2em] pb-[0.8em]">
              {[
                ["120", "Students"],
                ["22", "With alerts"],
                ["4", "Quiet 3+ weeks"],
              ].map(([n, label]) => (
                <div
                  key={label}
                  className="fx rounded-[0.7em] border bg-card px-[0.8em] py-[0.7em]"
                  style={{ "--i": 1 + TILES.indexOf(label) } as React.CSSProperties}
                >
                  <div className="font-heading text-[1.8em] leading-none font-semibold">{n}</div>
                  <div className="mt-[0.3em] text-muted-foreground">{label}</div>
                </div>
              ))}
            </div>
            <div className="space-y-[0.5em] px-[1.2em] pb-[0.9em]">
              <div className="text-[0.85em] font-semibold tracking-wide text-muted-foreground uppercase">
                Across all your students
              </div>
              {TRENDS.map(([label, n], i) => (
                <div
                  key={label}
                  className="fx flex items-center gap-[0.8em]"
                  style={{ "--i": 4 + i } as React.CSSProperties}
                >
                  <span className="w-[42%] shrink-0 truncate">{label}</span>
                  <span className="h-[0.8em] flex-1 overflow-hidden rounded-full bg-muted">
                    <span
                      className="fx-bar block h-full rounded-full bg-primary/70"
                      style={{ width: `${(n / 11) * 100}%` }}
                    />
                  </span>
                  <span className="w-[1.6em] text-right font-semibold tabular-nums">{n}</span>
                </div>
              ))}
            </div>
            <div className="space-y-[0.5em] border-t px-[1.2em] pt-[0.9em] pb-[9em]">
              <div className="text-[0.85em] font-semibold tracking-wide text-muted-foreground uppercase">
                Needs a human first
              </div>
              {STUDENTS.map((s, i) => (
                <div
                  key={s.name}
                  style={{ "--i": 9 + i } as React.CSSProperties}
                  className="fx flex items-start gap-[0.8em] rounded-[0.7em] border bg-card p-[0.7em]"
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
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* The student's side, overlapping the bottom corner */}
          <div
            className="fx absolute right-[-0.6em] bottom-[-2em] w-[66%] space-y-[0.7em] rounded-[1em] border bg-card p-[1em] shadow-[var(--shadow-float)]"
            style={{ "--i": 12 } as React.CSSProperties}
          >
            <div className="text-[0.85em] font-semibold tracking-wide text-muted-foreground uppercase">
              What students see
            </div>
            <p className="fx ml-auto w-fit rounded-[0.9em] rounded-br-[0.3em] bg-muted px-[0.9em] py-[0.4em]">
              Can I still get a B in CHEM 201?
            </p>
            <div className="fx flex gap-[0.7em]" style={{ "--i": 14 } as React.CSSProperties}>
              <span className="flex size-[1.8em] shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <AdvisorIcon className="size-[1.1em]" />
              </span>
              <p>
                <span className="font-semibold">Yes, but it&apos;s tight.</span> You need about{" "}
                <span className="font-semibold">88%</span> on what is left, and the final is 25% of your grade.
              </p>
            </div>
          </div>
        </div>
      </div>
      <figcaption className="text-center text-xs text-muted-foreground">
        Your office sees trends and who needs a human. Students ask the Advisor. Sample data.
      </figcaption>
    </figure>
  );
}
