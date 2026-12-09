import Link from "next/link";
import type { GpaResult, GpaSkipReason, SemesterGpa } from "@/shared/gpa";
import type { GpaRange, LeftOutReason, SemesterRange } from "@/features/progress/lib/gpa-range";

const REASON: Record<Exclude<GpaSkipReason, "pass-fail">, string> = {
  "no-credits": "no credits set",
  "no-grade": "no grade yet",
  "no-points": "its letter isn't on your grade scale",
};

const gpaText = (r: GpaResult | null) => (r && r.gpa !== null ? r.gpa.toFixed(2) : "—");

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

const LEFT_OUT_WHY: Record<LeftOutReason, string> = {
  "pass-fail": "pass/fail",
  "no-credits": "no credits set",
  "no-grade": "no grade yet",
  "not-a-letter": "its grade isn't a letter",
};

/**
 * The top of the GPA tab: three figures (Now, Likely finish, If I hit my goals) with a plain line under each, then the
 * credits earned. The low and high cases live in the bar below, under "See the range". Each number appears once.
 */
export function GpaCards({
  latest,
  completed,
  cumulative,
  atGoals,
  range = null,
  sem = null,
  creditsEarned = null,
  creditsRequired = null,
}: {
  latest: SemesterGpa | null;
  /** The cumulative GPA before the newest semester. */
  completed: GpaResult;
  /** The cumulative GPA with the newest semester at today's letters. */
  cumulative: GpaResult;
  /** The cumulative GPA if every course in the newest semester ends at its goal grade (used when there is no range). */
  atGoals: GpaResult;
  /** Where the cumulative GPA could finish, while the newest semester is being graded. */
  range?: GpaRange | null;
  /** The newest semester's projection: which courses count toward the goal figure, and which are left out. */
  sem?: SemesterRange | null;
  /** Total credits earned, from the transcript; null without one. */
  creditsEarned?: number | null;
  /** Credits needed to graduate, when set in Settings. */
  creditsRequired?: number | null;
}) {
  const semester = latest?.name ?? "this semester";
  const now = latest?.result ?? null;
  const notes = now && !sem ? leftOut(now) : null;
  const fromTranscript = creditsEarned !== null;
  const earned = creditsEarned ?? cumulative.credits;
  // Earned credits the GPA doesn't count: pass/fail, transfer and the like (from finished semesters only).
  const otherCredits = fromTranscript ? earned - completed.credits : 0;

  const goal = range ? range.goal : sem ? null : atGoals.gpa;
  const counted = sem ? sem.courseCount - sem.leftOut.length - sem.noGoal.length : 0;
  const goalBelowLikely = range !== null && goal !== null && goal < range.likely - 0.004;
  const missing = sem
    ? [
        ...sem.noGoal.map((c) => `${c} (no goal chosen yet)`),
        ...sem.leftOut.map((c) => `${c.code} (${LEFT_OUT_WHY[c.reason]})`),
      ]
    : [];

  return (
    <section aria-label="GPA" className="shrink-0">
      <div className="grid grid-cols-1 divide-y rounded-[var(--radius-panel)] border bg-card shadow-[var(--shadow-box)] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <GpaCard
          title="Now"
          value={gpaText(cumulative)}
          lines={[
            cumulative.credits > 0 ? `Your GPA with ${semester} at today's grades` : "No graded credits yet",
            gpaText(completed) !== gpaText(cumulative) && completed.gpa !== null
              ? `${gpaText(completed)} before ${semester}`
              : null,
            now && now.credits > 0 ? `${semester} alone: ${gpaText(now)}` : null,
            !fromTranscript && completed.priorCredits > 0
              ? `Includes the earlier GPA you entered (${credits(completed.priorCredits)} credits)`
              : null,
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
          title="Likely finish"
          value={range ? range.likely.toFixed(2) : "�"}
          lines={[
            range
              ? "Where it ends if the work still to come scores like your usual"
              : "Shows while a semester is being graded",
          ]}
        />
        <GpaCard
          title="If I hit my goals"
          value={goal !== null ? goal.toFixed(2) : "�"}
          lines={[
            sem
              ? goal !== null
                ? `Counts ${counted} of ${sem.courseCount} course${sem.courseCount === 1 ? "" : "s"}, each at its goal grade`
                : "Choose a goal for each course to see this"
              : latest
                ? "If every course ends at its goal grade"
                : null,
            goalBelowLikely ? "Lower than Likely: some goals sit below where you're headed" : null,
            missing.length > 0 ? `Left out: ${missing.join(", ")}` : null,
            sem && sem.defaultGoals.length > 0
              ? `Default goal, not chosen by you: ${sem.defaultGoals.join(", ")}`
              : null,
            ...(sem?.capped ?? []).map((c) => `${c.code}: goal ${c.goal}, best possible ${c.best}`),
          ]}
        />
        <GpaCard
          title="Credits earned"
          value={credits(earned)}
          suffix={creditsRequired !== null ? `of ${credits(creditsRequired)}` : undefined}
          lines={[
            otherCredits > 0.001
              ? `${credits(completed.credits)} count toward GPA � ${credits(otherCredits)} pass/fail and other`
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
        Credit-weighted; finished courses use their transcript grade, and pass/fail courses never count.{" "}
        <Link href="/settings/grading" className="underline underline-offset-4">
          Grade scale &amp; GPA
        </Link>
      </p>
    </section>
  );
}
