import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import { pastDisplayOrder } from "@/features/data/transcript/past-order";
import { PastSemesterList } from "@/features/data/transcript/components/past-semester-list";
import { AddPastCourse } from "@/features/data/transcript/components/add-past-course";
import { PastCourseEditor } from "@/features/data/transcript/components/past-course-editor";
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
        <div className="mt-auto space-y-2 border-t pt-2">
          <PastCourseEditor
            id={c.id}
            code={c.officialCode}
            title={c.title}
            grade={c.grade}
            credits={c.creditsAttempted}
            notes={c.notes}
            manual={c.manual}
            matchedId={c.matched?.id ?? null}
            canTrack={c.gradeType === "letter" || c.gradeType === "pass-fail"}
          />
          <div className="truncate text-sm text-muted-foreground">
            {open > 0 ? (
              <Link href="/transcript" className="flex items-center gap-1.5 text-amber-700 dark:text-amber-500">
                <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
                Differs from the app. Review
              </Link>
            ) : overridden > 0 ? (
              "Using the app's value (overridden)"
            ) : c.manual ? (
              "Entered by you"
            ) : (
              "From your transcript"
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * The past semesters from the student's transcript, listed under the Dashboard's own semesters the same way: a bar per
 * semester that opens to show its courses as cards. A past semester can be reordered by dragging, but not renamed or given a syllabus. Each course can be edited by hand, and a course the transcript lacks can be added.
 */
export async function EarlierSemesters() {
  const { terms, openMismatches } = await getTranscriptHistory();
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
      <PastSemesterList
        reordered={terms.some((t) => t.position !== null)}
        items={pastDisplayOrder(terms).map((t) => ({
          id: t.id,
          name: t.name,
          stats: (
            <span className="flex flex-wrap items-baseline justify-end gap-x-4 gap-y-0.5 pr-1 text-xs text-muted-foreground tabular-nums">
              <span>
                Semester GPA{" "}
                <strong className="text-sm text-foreground">{t.gpa !== null ? t.gpa.toFixed(2) : "Pass/fail"}</strong>
              </span>
              <span>
                Cumulative GPA{" "}
                <strong className="text-sm text-foreground">
                  {t.cumulativeGpa !== null ? t.cumulativeGpa.toFixed(2) : "—"}
                </strong>
              </span>
              <span>
                {t.courses.length} {t.courses.length === 1 ? "course" : "courses"} · {credits(t.creditsEarned)} credits
              </span>
            </span>
          ),
          content: (
            <>
              {t.courses.map((c) => (
                <PastCourseCard key={c.id} c={c} />
              ))}
            </>
          ),
        }))}
      />
      <AddPastCourse semesters={[...terms].reverse().map((t) => t.name)} />
      <p className="text-right text-xs text-muted-foreground">
        From your transcript.{" "}
        <Link href="/transcript" className="underline underline-offset-4">
          Open transcript history
        </Link>
      </p>
    </section>
  );
}
