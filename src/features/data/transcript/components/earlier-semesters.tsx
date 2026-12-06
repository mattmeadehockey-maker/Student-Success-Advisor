import { AlertTriangle, ChevronRight } from "lucide-react";
import Link from "next/link";
import { PastCourseName } from "@/features/data/transcript/components/past-course-name";
import { getTranscriptHistory, type PastCourseView } from "@/features/data/data/transcript";
import { GRADE_TYPE_LABELS } from "@/features/data/transcript/types";

const credits = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, ""));

/** What to show big on a past course's card: the final grade, or what kind of result it was. */
function finalGrade(c: PastCourseView): { big: string; note: string | null } {
  if (c.gradeType === "letter" && c.grade) return { big: c.grade, note: null };
  if (c.gradeType === "in-progress") return { big: "—", note: "In progress" };
  return { big: c.grade ?? "—", note: GRADE_TYPE_LABELS[c.gradeType] };
}

/** A past course as a card, laid out like a current course's card: banner, name, final grade and credits. */
function PastCourseCard({ c }: { c: PastCourseView }) {
  const { big, note } = finalGrade(c);
  const open = c.check?.open ?? 0;
  const overridden = c.check?.overridden ?? 0;
  return (
    <div className="flex flex-col overflow-hidden rounded-md border bg-card">
      <div className="h-20 shrink-0 bg-muted" aria-hidden />
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="min-w-0">
          <PastCourseName
            id={c.id}
            label={c.displayName ?? c.title}
            officialTitle={c.title}
            displayName={c.displayName}
          />
          <p className="truncate text-sm text-muted-foreground">{c.officialCode}</p>
        </div>
        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="label-caps">Final</div>
            <div className="figure text-2xl leading-8">
              {big}
              {note && <span className="ml-2 text-sm font-medium text-muted-foreground">{note}</span>}
            </div>
          </div>
          <div className="text-right">
            <div className="label-caps">Credits</div>
            <div className="figure text-2xl leading-8">{credits(c.creditsEarned)}</div>
          </div>
        </div>
        <div className="mt-auto truncate border-t pt-2 text-sm text-muted-foreground">
          {open > 0 ? (
            <Link href="/transcript" className="flex items-center gap-1.5 text-amber-700 dark:text-amber-500">
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
              Differs from the app. Review
            </Link>
          ) : overridden > 0 ? (
            "Using the app's value (overridden)"
          ) : (
            "From your transcript"
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * The past semesters from the student's transcript, listed under the Dashboard's own semesters the same way: a bar per
 * semester that opens to show its courses as cards. Read-only (a past semester can't be renamed, reordered or given a
 * syllabus here). Shows nothing until a transcript is imported.
 */
export async function EarlierSemesters() {
  const { terms, openMismatches } = await getTranscriptHistory();
  if (terms.length === 0) return null;
  return (
    <section aria-label="Earlier semesters" className="mt-3 space-y-2">
      {openMismatches > 0 && (
        <p role="status" className="rounded-md border border-amber-500/60 p-2 text-sm">
          {openMismatches === 1 ? "1 difference" : `${openMismatches} differences`} between your transcript and the app.{" "}
          <Link href="/transcript" className="font-medium underline underline-offset-4">
            Review
          </Link>
        </p>
      )}
      <ul className="space-y-2" aria-label="Earlier semesters from your transcript">
        {[...terms].reverse().map((t) => (
          <li key={t.id} className="overflow-hidden rounded-md border">
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center gap-1.5 bg-muted px-2 py-1.5">
                <ChevronRight
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
                  aria-hidden
                />
                <span className="min-w-0 truncate px-1.5 text-base font-bold">{t.name}</span>
                <span className="ml-auto flex shrink-0 flex-wrap items-baseline justify-end gap-x-4 gap-y-0.5 pr-1 text-xs text-muted-foreground tabular-nums">
                  <span>
                    Semester GPA{" "}
                    <strong className="text-sm text-foreground">
                      {t.gpa !== null ? t.gpa.toFixed(2) : "Pass/fail"}
                    </strong>
                  </span>
                  <span>
                    Cumulative GPA{" "}
                    <strong className="text-sm text-foreground">
                      {t.cumulativeGpa !== null ? t.cumulativeGpa.toFixed(2) : "—"}
                    </strong>
                  </span>
                  <span>
                    {t.courses.length} {t.courses.length === 1 ? "course" : "courses"} · {credits(t.creditsEarned)}{" "}
                    credits
                  </span>
                </span>
              </summary>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-4 border-t px-3 py-3">
                {t.courses.map((c) => (
                  <PastCourseCard key={c.id} c={c} />
                ))}
              </div>
            </details>
          </li>
        ))}
      </ul>
      <p className="text-right text-xs text-muted-foreground">
        From your transcript.{" "}
        <Link href="/transcript" className="underline underline-offset-4">
          Open transcript history
        </Link>
      </p>
    </section>
  );
}
