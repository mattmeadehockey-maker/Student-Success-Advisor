import { AlertTriangle, MoonStar, UserRound } from "lucide-react";
import { Logo } from "@/shared/brand/logo";

/** Sample students for the picture: invented names and numbers, never a real student. */
const STUDENTS = [
  { name: "Jordan P.", alerts: ["CHEM 201 fell 6 points", "4 missing assignments"], tone: "high" },
  { name: "Maya R.", alerts: ["A course is below her own goal"], tone: "mid" },
  { name: "Sam T.", alerts: ["Has stopped using the app"], tone: "mid" },
  { name: "Alex W.", alerts: [], tone: "ok" },
] as const;

const ALT =
  "Sample of the advising office's view. Four tiles: 24 students, 6 with alerts, 2 not active for over 3 weeks, 1 booking this week. A list of students with alerts first, such as Jordan P., whose chemistry grade fell 6 points and who has 4 missing assignments. The names and numbers are invented.";

/**
 * The advising office's view, drawn with the site's own styles (not a screenshot, so it stays sharp and themed). It
 * mirrors what the real advisor page shows: a summary per student and alerts first. Sizes are in em off the stage's
 * width so it scales as one piece.
 */
export function OfficePreview() {
  return (
    <figure className="space-y-3">
      <div
        role="img"
        aria-label={ALT}
        className="@container overflow-hidden rounded-2xl border bg-background shadow-[var(--shadow-float)]"
      >
        <div aria-hidden className="text-[max(9px,2.6cqw)] leading-snug">
          <div className="flex items-center gap-[0.7em] border-b bg-sidebar px-[1.2em] py-[0.8em]">
            <Logo size="1.8em" decorative />
            <span className="font-semibold">Advising office</span>
            <span className="ml-auto rounded-full bg-primary/10 px-[0.7em] py-[0.15em] font-medium text-primary">
              Sample data
            </span>
          </div>
          <div className="grid grid-cols-4 gap-[0.7em] p-[1.2em] pb-[0.8em]">
            {[
              ["24", "Students"],
              ["6", "With alerts"],
              ["2", "Quiet 3+ weeks"],
              ["1", "Booking this week"],
            ].map(([n, label]) => (
              <div key={label} className="rounded-[0.7em] border bg-card px-[0.8em] py-[0.7em]">
                <div className="font-heading text-[1.8em] leading-none font-semibold">{n}</div>
                <div className="mt-[0.3em] text-muted-foreground">{label}</div>
              </div>
            ))}
          </div>
          <div className="space-y-[0.6em] px-[1.2em] pb-[1.2em]">
            <div className="font-semibold text-muted-foreground uppercase tracking-wide text-[0.85em]">
              Needs a human first
            </div>
            {STUDENTS.map((s) => (
              <div key={s.name} className="flex items-start gap-[0.8em] rounded-[0.7em] border bg-card p-[0.8em]">
                <span className="flex size-[2.2em] shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <UserRound className="size-[1.2em]" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{s.name}</div>
                  {s.alerts.length > 0 ? (
                    <ul className="mt-[0.3em] flex flex-wrap gap-[0.4em]">
                      {s.alerts.map((a) => (
                        <li
                          key={a}
                          className="inline-flex items-center gap-[0.35em] rounded-full bg-amber-500/15 px-[0.7em] py-[0.15em] text-amber-800 dark:text-amber-300"
                        >
                          {a.startsWith("Has stopped") ? (
                            <MoonStar className="size-[1em]" />
                          ) : (
                            <AlertTriangle className="size-[1em]" />
                          )}
                          {a}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="mt-[0.2em] text-muted-foreground">On track in every course</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <figcaption className="text-center text-xs text-muted-foreground">
        What your office sees: a summary and alerts for each student, alerts first. Sample data.
      </figcaption>
    </figure>
  );
}
