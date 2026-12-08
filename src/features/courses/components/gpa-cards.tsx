import Link from "next/link";
import type { GpaResult, GpaSkipReason, SemesterGpa } from "@/shared/gpa";
import { GpaToggle } from "./gpa-toggle";

const REASON: Record<Exclude<GpaSkipReason, "pass-fail">, string> = {
  "no-credits": "no credits set",
  "no-grade": "no grade yet",
  "no-points": "its letter isn't on your grade scale",
};

const gpaText = (r: GpaResult | null) => (r && r.gpa !== null ? r.gpa.toFixed(2) : "—");
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const credits = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** The courses a semester's GPA leaves out, in plain words: pass/fail ones first, then the ones that can't count yet. */
function leftOut(result: GpaResult): { passFail: string | null; other: string | null; needsCredits: boolean } {
  const pf = result.skipped.filter((s) => s.reason === "pass-fail").map((s) => s.code);
  const other = result.skipped.filter((s) => s.reason !== "pass-fail");
  return {
    passFail:
      pf.length === 0
        ? null
        : `${pf.join(", ")} ${pf.length === 1 ? "is" : "are"} pass/fail, so ${pf.length === 1 ? "it isn't" : "they aren't"} in your GPA.`,
    other:
      other.length === 0
        ? null
        : `Not counted yet: ${other.map((s) => `${s.code} (${REASON[s.reason as keyof typeof REASON]})`).join(", ")}.`,
    needsCredits: other.some((s) => s.reason === "no-credits"),
  };
}

function GpaCard({
  title,
  value,
  lines,
  children,
}: {
  title: string;
  value: string;
  lines: (string | null)[];
  children?: React.ReactNode;
}) {
  return (
    <div className="space-y-1 p-4">
      <h3 className="text-sm font-bold text-muted-foreground">{title}</h3>
      <div className="figure text-3xl leading-9">{value}</div>
      {lines
        .filter((l): l is string => !!l)
        .map((l) => (
          <p key={l} className="text-xs text-muted-foreground">
            {l}
          </p>
        ))}
      {children}
    </div>
  );
}

/**
 * The GPA section of the Gradebook's Courses tab: this semester's GPA, the cumulative GPA before it, and the cumulative GPA
 * if every course ends at its goal grade. It can be hidden; the choice is kept in this browser.
 */
export function GpaCards({
  latest,
  completed,
  cumulative,
  atGoals,
  creditsEarned = null,
}: {
  latest: SemesterGpa | null;
  /** The cumulative GPA before the newest semester. */
  completed: GpaResult;
  /** The cumulative GPA with the newest semester at today's letters. */
  cumulative: GpaResult;
  /** The cumulative GPA if every course in the newest semester ends at its goal grade. */
  atGoals: GpaResult;
  /** Total credits earned, from the transcript; null without one. */
  creditsEarned?: number | null;
}) {
  const semester = latest?.name ?? "this semester";
  const now = latest?.result ?? null;
  const notes = now ? leftOut(now) : null;
  const fromTranscript = creditsEarned !== null;
  // Compare the unrounded GPAs: two figures that both show 3.73 can still differ by a few thousandths.
  const exact = (r: GpaResult) => (r.credits > 0 ? r.qualityPoints / r.credits : null);
  const before = exact(completed);
  const after = exact(atGoals);
  const change = before !== null && after !== null ? Math.round((after - before) * 1000) / 1000 : null;
  const panelId = "gpa-panel";

  return (
    <section aria-labelledby="gpa-title" className="mb-4 shrink-0">
      <div className="mb-1.5 flex items-center gap-2">
        <h2 id="gpa-title" className="label-caps">
          GPA
        </h2>
        <GpaToggle panelId={panelId} />
      </div>
      <div id={panelId} data-slot="gpa-panel">
        <div className="grid grid-cols-1 divide-y rounded-md border bg-card md:grid-cols-3 md:divide-x md:divide-y-0">
          <GpaCard
            title="Current semester GPA"
            value={gpaText(now)}
            lines={[
              latest
                ? now && now.credits > 0
                  ? `${semester} · ${plural(now.counted, "course")}, ${credits(now.credits)} credits · at today's grades`
                  : `${semester} · no course counts yet`
                : "Add a course to see it",
            ]}
          >
            {notes?.passFail && <p className="text-xs text-muted-foreground">{notes.passFail}</p>}
            {notes?.other && <p className="text-xs text-amber-700 dark:text-amber-400">{notes.other}</p>}
            {notes?.needsCredits && (
              <p className="text-xs text-muted-foreground">
                Set each course&apos;s credits in{" "}
                <Link href="/settings" className="underline underline-offset-4">
                  Settings
                </Link>
                .
              </p>
            )}
          </GpaCard>
          <GpaCard
            title="Current cumulative GPA"
            value={gpaText(completed)}
            lines={[
              completed.credits > 0
                ? `Before ${semester} · ${credits(completed.credits)} graded credits`
                : `No finished semesters before ${semester} yet`,
              fromTranscript
                ? `Final grades from your transcript · ${credits(creditsEarned)} credits earned`
                : completed.priorCredits > 0
                  ? `Includes the earlier GPA you entered (${credits(completed.priorCredits)} credits)`
                  : null,
            ]}
          />
          <GpaCard
            title="GPA if you hit your goals"
            value={gpaText(atGoals)}
            lines={[
              `If every ${semester} course ends at its goal grade · ${credits(atGoals.credits)} graded credits`,
              cumulative.gpa === null ? null : `At today's grades it would be ${gpaText(cumulative)}`,
              change === null || latest === null
                ? null
                : change === 0
                  ? "No change from your current cumulative GPA"
                  : `${change > 0 ? "Up" : "Down"} ${Math.abs(change).toFixed(Math.abs(change) >= 0.01 ? 2 : 3)} from your current cumulative GPA`,
            ]}
          />
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">
          GPA is credit-weighted: each course&apos;s grade points times its credits, divided by the credits that count.{" "}
          {fromTranscript
            ? "Finished courses use the final grade on your transcript; the rest use their letter today."
            : "Each course counts with its letter today, from the scores entered so far."}{" "}
          Pass/fail courses never count.{" "}
          <Link href="/settings/grading" className="underline underline-offset-4">
            Grade scale &amp; GPA
          </Link>
        </p>
      </div>
    </section>
  );
}
