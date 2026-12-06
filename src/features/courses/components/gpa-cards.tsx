import Link from "next/link";
import type { GpaResult, GpaSkipReason, SemesterGpa } from "@/shared/gpa";

const REASON: Record<GpaSkipReason, string> = {
  "pass-fail": "pass/fail",
  "no-credits": "no credits set",
  "no-grade": "no grade yet",
  "no-points": "letter not in your scale",
};

/** "CHEM 201 (no credits set), BIO 110 (no grade yet)": what was left out, and why. */
function skippedNote(result: GpaResult): string | null {
  const notable = result.skipped.filter((s) => s.reason !== "pass-fail");
  if (notable.length === 0) return null;
  return notable.map((s) => `${s.code} (${REASON[s.reason]})`).join(", ");
}

function GpaCard({ title, subtitle, result }: { title: string; subtitle: string; result: GpaResult | null }) {
  const note = result ? skippedNote(result) : null;
  const needsCredits = result?.skipped.some((s) => s.reason === "no-credits");
  return (
    <div className="space-y-1 p-4">
      <h2 className="text-sm font-bold text-muted-foreground">{title}</h2>
      <div>
        <div className="figure text-3xl leading-9">{result?.gpa !== null && result ? result.gpa.toFixed(2) : "—"}</div>
        <p className="text-xs text-muted-foreground">
          {result && result.credits > 0
            ? `${result.counted} course${result.counted === 1 ? "" : "s"}, ${result.credits} credit${result.credits === 1 ? "" : "s"} · ${subtitle}`
            : subtitle}
        </p>
        {note && <p className="text-xs text-amber-700 dark:text-amber-400">Not counted: {note}.</p>}
        {needsCredits && (
          <p className="text-xs text-muted-foreground">
            Enter each course&apos;s graded credits in{" "}
            <Link href="/settings" className="underline underline-offset-4">
              Settings
            </Link>
            .
          </p>
        )}
      </div>
    </div>
  );
}

/** The newest semester's GPA and the cumulative GPA, as of today, from the grades entered so far. */
export function GpaCards({
  latest,
  cumulative,
  creditsEarned = null,
}: {
  latest: SemesterGpa | null;
  cumulative: GpaResult;
  /** Total credits earned, from the transcript; null without one. */
  creditsEarned?: number | null;
}) {
  return (
    <section aria-label="GPA" className="mb-4 shrink-0">
      <div className="grid grid-cols-1 divide-y rounded-md border bg-card sm:grid-cols-2 sm:divide-x sm:divide-y-0">
        <GpaCard
          title={latest ? `${latest.name} GPA` : "Semester GPA"}
          subtitle={latest ? "as of today" : "Add a course to see it"}
          result={latest?.result ?? null}
        />
        <GpaCard
          title="Cumulative GPA"
          subtitle={
            creditsEarned !== null
              ? `with your transcript · ${creditsEarned} credits earned, as of today`
              : cumulative.priorCredits > 0
                ? `includes ${cumulative.priorCredits} earlier credits, as of today`
                : "all courses, as of today"
          }
          result={cumulative}
        />
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">
        Credit-weighted from your current grades; pass/fail courses aren&apos;t counted.{" "}
        <Link href="/settings/grading" className="underline underline-offset-4">
          Grade scale &amp; GPA
        </Link>
      </p>
    </section>
  );
}
