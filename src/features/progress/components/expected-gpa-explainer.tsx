import type { CourseExpectation, SemesterRange } from "@/features/progress/lib/gpa-range";
import { formatPercent } from "@/shared/lib/format";

function leftText(c: CourseExpectation): string {
  if (c.left.length === 0) return "Nothing left to grade";
  return c.left
    .map((l) => {
      const what =
        l.kind === "other"
          ? l.count === 1
            ? "other item"
            : "other items"
          : l.count === 1
            ? l.label.replace(/s$/, "").toLowerCase()
            : l.label.toLowerCase();
      return l.usual === null
        ? `${l.count} ${what}`
        : `${l.count} ${what} at ${Math.round(l.usual)}%${l.fromCourse ? " (your grade so far)" : ""}`;
    })
    .join(", ");
}

/** Plain words for what Today, Expected, the range and the goals mean, with each course's own numbers. */
export function ExpectedGpaExplainer({ semester }: { semester: SemesterRange }) {
  const rows = semester.expectations;
  return (
    <details className="group mt-4 rounded-lg border bg-muted/40 px-4 py-3 text-sm">
      <summary className="cursor-pointer list-none font-medium marker:hidden">
        <span className="mr-1 inline-block transition-transform group-open:rotate-90" aria-hidden>
          ›
        </span>
        How these numbers are worked out
      </summary>
      <div className="mt-3 space-y-3 text-sm leading-relaxed">
        <p className="text-muted-foreground">
          The chart shows your <span className="font-semibold text-foreground">cumulative</span> GPA: earlier semesters
          plus this one. The semester on its own is the smaller figure under the big number.
        </p>
        <dl className="space-y-2">
          <div>
            <dt className="font-semibold">Today</dt>
            <dd className="text-muted-foreground">
              Your cumulative GPA from the grades so far, counting this semester as it stands.
            </dd>
          </div>
          <div>
            <dt className="font-semibold">Expected cumulative</dt>
            <dd className="text-muted-foreground">
              Your cumulative GPA once this semester ends, if the work left scores like your averages so far: exams at
              your exam average, quizzes at your quiz average (your course grade if there is little to go on).
            </dd>
          </div>
          <div>
            <dt className="font-semibold">Range</dt>
            <dd className="text-muted-foreground">
              The cumulative GPA if everything left scores your lowest so far (low) or 100% (high).
            </dd>
          </div>
          <div>
            <dt className="font-semibold">If you hit your goals</dt>
            <dd className="text-muted-foreground">
              The cumulative GPA with every course this semester at the goal letter you set.
            </dd>
          </div>
        </dl>
        {rows.length > 0 && (
          <div>
            <p className="mb-1 font-semibold">Course by course</p>
            <ul className="divide-y rounded-md border bg-card">
              {rows.map((c) => (
                <li key={c.code} className="grid gap-x-4 gap-y-0.5 px-3 py-2 sm:grid-cols-[7rem_1fr]">
                  <span className="font-medium">{c.code}</span>
                  <span className="text-muted-foreground">
                    <span className="text-foreground">
                      {c.nowLetter ?? "-"} ({formatPercent(c.nowPercent)}) today
                      {" → "}
                      {c.likelyLetter ?? "-"} ({formatPercent(c.likelyPercent)}) expected
                    </span>
                    <span className="block text-xs">Still to come: {leftText(c)}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">
              Expected cumulative runs below Today when what is left leans on work you score lower on.
            </p>
          </div>
        )}
      </div>
    </details>
  );
}
