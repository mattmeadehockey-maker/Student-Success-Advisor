import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { pastDisplayOrder } from "@/features/data/transcript/past-order";
import { PastSemesterList } from "@/features/data/transcript/components/past-semester-list";
import { GradeLetter } from "@/shared/components/grade-letter";
import { PastCourseRow } from "@/features/data/transcript/components/past-course-row";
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

/** What the row says about where the numbers came from. */
function sourceNote(c: PastCourseView): ReactNode {
  const open = c.check?.open ?? 0;
  const overridden = c.check?.overridden ?? 0;
  if (open > 0)
    return (
      <Link href="/transcript" className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-500">
        <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
        Differs from the app. Review
      </Link>
    );
  if (overridden > 0) return "Using the app's value (overridden)";
  if (c.manual) return "Entered by you";
  return "From your transcript";
}

/** A past course as a row, laid out like a current course's row: name, where the numbers came from, final grade, credits. */
function PastCourseRowView({ c }: { c: PastCourseView }) {
  const { big, note } = finalGrade(c);
  const label = c.displayName ?? c.title;
  return (
    <PastCourseRow
      label={label}
      main={
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto_3.5rem] items-center gap-x-4 px-1 py-3 md:grid-cols-[auto_minmax(0,1fr)_minmax(0,1.3fr)_auto_3.5rem]">
          <span className="size-2.5 shrink-0 rounded-full bg-muted-foreground/40" aria-hidden />
          <div className="min-w-0">
            <PastCourseName id={c.id} label={label} officialTitle={c.title} displayName={c.displayName} />
            <div className="truncate text-xs text-muted-foreground">{c.officialCode}</div>
          </div>
          <div className="hidden min-w-0 truncate text-xs text-muted-foreground md:block">{sourceNote(c)}</div>
          <div className="flex flex-col items-end gap-0.5 text-right">
            <GradeLetter grade={big} className="text-lg" />
            {note && <div className="text-xs text-muted-foreground">{note}</div>}
          </div>
          <div className="text-right text-sm tabular-nums text-muted-foreground">
            {credits(c.creditsEarned)} <span className="text-xs">cr</span>
          </div>
        </div>
      }
      editor={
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
          defaultOpen
        />
      }
    />
  );
}

/**
 * The past semesters from the student's transcript, listed under the Dashboard's own semesters the same way: a bar per
 * semester that opens to show its courses as cards. A past semester can be reordered by dragging, but not renamed or given a syllabus. Each course can be edited by hand, and a course the transcript lacks can be added.
 */
export async function EarlierSemesters() {
  const { terms, openMismatches } = await getTranscriptHistory();
  return (
    <section aria-label="Earlier semesters" className="mt-5 space-y-3">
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
            <>
              {t.courses.length} {t.courses.length === 1 ? "course" : "courses"} · {credits(t.creditsEarned)} credits ·
              GPA {t.gpa !== null ? t.gpa.toFixed(2) : "Pass/fail"}
            </>
          ),
          content: (
            <>
              {t.courses.map((c) => (
                <PastCourseRowView key={c.id} c={c} />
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
