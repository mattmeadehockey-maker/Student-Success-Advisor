import type { CourseExpectation, SemesterRange } from "@/features/progress/lib/gpa-range";
import { formatPercent } from "@/shared/lib/format";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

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
export function ExpectedGpaExplainer({ semester, semesterName }: { semester: SemesterRange; semesterName: string }) {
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
        <dl className="space-y-2">
          <div>
            <dt className="font-semibold">Today</dt>
            <dd className="text-muted-foreground">Your GPA using only the grades you have so far.</dd>
          </div>
          <div>
            <dt className="font-semibold">Expected</dt>
            <dd className="text-muted-foreground">
              Where {semesterName} ends if the rest of the work goes like what you have done so far: each remaining exam
              at your exam average, each quiz at your quiz average, and so on (or your grade in that course so far when
              there is little to go on). Each course gets a final grade and letter, and the letters make the GPA.
            </dd>
          </div>
          <div>
            <dt className="font-semibold">Range</dt>
            <dd className="text-muted-foreground">
              The low end counts everything left at the lowest score you have had in that course. The high end counts
              100% on everything left.
            </dd>
          </div>
          <div>
            <dt className="font-semibold">If you hit your goals</dt>
            <dd className="text-muted-foreground">Each course counted at the goal letter you set for it.</dd>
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
              Expected can be lower than Today when what is left leans on work you score lower on, such as heavy exams
              after high homework scores. {plural(rows.length, "course counts", "courses count")} here; pass/fail and
              finished courses are left out.
            </p>
          </div>
        )}
      </div>
    </details>
  );
}
