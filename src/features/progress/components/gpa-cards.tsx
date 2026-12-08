import Link from "next/link";
import type { GpaResult, GpaSkipReason, SemesterGpa } from "@/shared/gpa";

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
  suffix,
  lines,
  children,
}: {
  title: string;
  value: string;
  /** Quiet text after the figure, e.g. "of 120". */
  suffix?: string;
  lines: (string | null)[];
  children?: React.ReactNode;
}) {
  return (
    <div className="space-y-1 p-5">
      <h3 className="label-caps">{title}</h3>
      <div className="figure text-4xl leading-10 tabular-nums">
        {value}
        {suffix && <span className="ml-2 text-lg font-normal text-muted-foreground">{suffix}</span>}
      </div>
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
 * The GPA section of the Gradebook's GPA tab: this semester's GPA, the cumulative GPA (finished semesters plus this one
 * at today's grades), the cumulative GPA if every course ends at its goal grade, and the credits earned. Each number
 * appears once.
 */
export function GpaCards({
  latest,
  completed,
  cumulative,
  atGoals,
  goalGpa,
  creditsEarned = null,
  creditsRequired = null,
  capped = [],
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
  /** Credits needed to graduate, when set in Settings. */
  creditsRequired?: number | null;
  /** The goals GPA worked out with the could-finish range, so the two always agree; falls back to `atGoals`. */
  goalGpa?: number;
  /** Goals that are out of reach, counted at their best grade in the goals GPA. */
  capped?: { code: string; goal: string; best: string }[];
}) {
  const semester = latest?.name ?? "this semester";
  const now = latest?.result ?? null;
  const notes = now ? leftOut(now) : null;
  const fromTranscript = creditsEarned !== null;
  // Compare the unrounded GPAs: two figures that both show 3.73 can still differ by a few thousandths.
  const exact = (r: GpaResult) => (r.credits > 0 ? r.qualityPoints / r.credits : null);
  const before = exact(completed);
  const after = goalGpa !== undefined ? goalGpa : exact(atGoals);
  const change = before !== null && after !== null ? Math.round((after - before) * 1000) / 1000 : null;
  const earned = creditsEarned ?? cumulative.credits;
  // Earned credits the GPA doesn't count: pass/fail, transfer and the like (from finished semesters only).
  const otherCredits = fromTranscript ? earned - completed.credits : 0;

  return (
    <section aria-label="GPA" className="shrink-0">
      <div className="grid grid-cols-1 divide-y rounded-[var(--radius-panel)] border bg-card shadow-[var(--shadow-box)] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <GpaCard
          title="Semester GPA"
          value={gpaText(now)}
          lines={[
            latest
              ? now && now.credits > 0
                ? `${semester} · ${plural(now.counted, "course")} · ${credits(now.credits)} credits`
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
          title="Cumulative GPA"
          value={gpaText(cumulative)}
          lines={[
            cumulative.credits > 0 ? `Counts ${semester} at today's grades` : "No graded credits yet",
            // Only worth saying when this semester moves it.
            gpaText(completed) !== gpaText(cumulative) && completed.gpa !== null
              ? `${gpaText(completed)} before ${semester}`
              : null,
            !fromTranscript && completed.priorCredits > 0
              ? `Includes the earlier GPA you entered (${credits(completed.priorCredits)} credits)`
              : null,
          ]}
        />
        <GpaCard
          title="GPA at your goals"
          value={goalGpa !== undefined ? goalGpa.toFixed(2) : gpaText(atGoals)}
          lines={[
            latest ? "If every goal is met" : null,
            ...capped.map((c) => `${c.code} can't reach its ${c.goal} goal, so it counts at ${c.best}`),
            change === null || latest === null
              ? null
              : change === 0
                ? "No change from your cumulative GPA"
                : `${change > 0 ? "Up" : "Down"} ${Math.abs(change).toFixed(Math.abs(change) >= 0.01 ? 2 : 3)} from ${gpaText(completed)}`,
          ]}
        />
        <GpaCard
          title="Credits earned"
          value={credits(earned)}
          suffix={creditsRequired !== null ? `of ${credits(creditsRequired)}` : undefined}
          lines={[
            otherCredits > 0.001
              ? `${credits(completed.credits)} count toward GPA · ${credits(otherCredits)} pass/fail and other`
              : fromTranscript
                ? "From your transcript"
                : "Graded credits so far",
          ]}
        >
          {creditsRequired !== null && creditsRequired > 0 ? (
            <div
              className="mt-2 h-1.5 rounded-full bg-muted"
              role="img"
              aria-label={`${credits(earned)} of ${credits(creditsRequired)} credits`}
            >
              <div
                className="h-full rounded-full bg-primary/70"
                style={{ width: `${Math.min(100, (earned / creditsRequired) * 100)}%` }}
              />
            </div>
          ) : (
            <p className="text-xs">
              <Link href="/settings/grading" className="text-primary hover:underline">
                Set your credits to graduate
              </Link>
            </p>
          )}
        </GpaCard>
      </div>
      <p className="mt-2 max-w-3xl text-xs text-muted-foreground">
        Credit-weighted, at today&apos;s grades; finished courses use their transcript grade, and pass/fail courses
        never count.{" "}
        <Link href="/settings/grading" className="underline underline-offset-4">
          Grade scale &amp; GPA
        </Link>
      </p>
    </section>
  );
}
