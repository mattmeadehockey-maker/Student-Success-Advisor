import { canvasNameParts, officialLine } from "@/shared/lib/course-name";
import { AlertTriangle, FileText, Settings, Upload } from "lucide-react";
import Link from "next/link";
import { Hideable } from "@/shared/components/hideable";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CourseNameEdit } from "@/features/courses/components/course-name-edit";
import { CourseWorkbench } from "@/features/courses/components/course-workbench";
import { CourseSkeleton } from "@/features/courses/components/course-skeleton";
import { buttonVariants } from "@/shared/ui/button";
import type { Metadata } from "next";
import { and, eq } from "drizzle-orm";
import { getCourseDetail, getCurrentStudent } from "@/shared/data/courses";
import { courses } from "@/shared/db/schema";
import { studentScale } from "@/shared/data/gpa-store";
import { isProvisional } from "@/shared/data/provisional";
import { db } from "@/shared/db/client";
import { formatDay, ymdInTz } from "@/shared/lib/dates";
import { workingTarget } from "@/shared/grades";
import { getCourseSyllabi } from "@/features/courses/data/syllabus";

/** The tab shows the course's own name (only for the signed-in student's own course). */
export async function generateMetadata({ params }: PageProps<"/courses/[id]">): Promise<Metadata> {
  const { id } = await params;
  const student = await getCurrentStudent().catch(() => null);
  const course = student
    ? db
        .select({ code: courses.code, displayName: courses.displayName })
        .from(courses)
        .where(and(eq(courses.id, id), eq(courses.studentId, student.id)))
        .get()
    : undefined;
  return { title: course ? (course.displayName ?? course.code) : "Course" };
}

export default function CoursePage({ params, searchParams }: PageProps<"/courses/[id]">) {
  return (
    <Suspense fallback={<CourseSkeleton />}>
      <CourseDetailContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/** Which syllabus this course has, or that it has none: a grade is only as good as the rules behind it. */
async function SyllabusNote({ courseId, studentId }: { courseId: string; studentId: string }) {
  const docs = await getCourseSyllabi(courseId);
  const latest = docs.find((d) => d.status === "confirmed") ?? docs[0];
  if (!latest && isProvisional(db, studentId, courseId))
    return (
      <Link
        href={`/settings/uploads?course=${courseId}`}
        className="rounded-full border border-dashed px-3 py-1 text-xs text-muted-foreground hover:text-foreground"
      >
        From Canvas: upload the syllabus to confirm the weights and rules.
      </Link>
    );
  if (!latest)
    return (
      <span className="rounded-full border border-dashed px-3 py-1 text-xs text-muted-foreground">
        No syllabus yet. Grades follow Canvas&apos;s assignment groups.
      </span>
    );
  return (
    <span className="flex max-w-[22rem] items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
      <Link
        href={`/syllabus/${latest.id}`}
        title={`${latest.originalName} · ${latest.when}`}
        className="flex min-w-0 items-center gap-1.5 hover:text-foreground"
      >
        <FileText className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">
          Syllabus: {latest.originalName} ·{" "}
          {latest.status === "confirmed" ? latest.when : `${latest.when}, not imported yet`}
        </span>
      </Link>
      {docs.length > 1 && (
        <Link href="/settings/uploads#uploaded" className="shrink-0 underline underline-offset-4 hover:text-foreground">
          +{docs.length - 1} more
        </Link>
      )}
    </span>
  );
}

async function CourseDetailContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  // ?tab=assignments opens that view first (the Statistics page links to it).
  const { tab, s: scenario, grades } = await searchParams;
  const d = await getCourseDetail(id);
  if (!d) notFound();
  const s = d.summary;

  return (
    <div className="flex flex-1 flex-col gap-3">
      <header className="flex shrink-0 flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="font-heading text-[26px] leading-tight font-semibold tracking-tight">
            <CourseNameEdit
              courseId={s.id}
              color={s.color}
              label={s.code}
              officialCode={s.officialCode}
              displayName={s.displayName}
              officialTitle={officialLine(s)}
            />
          </h1>
          <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="About this course">
            {[
              d.instructor,
              d.term ?? canvasNameParts(s.name)?.term,
              canvasNameParts(s.name)?.section,
              d.transcriptGrade || d.reported ? "Completed and graded" : null,
              s.gradingMode === "weighted" ? "Weighted categories" : "Total points",
            ]
              .filter((t): t is string => !!t)
              .map((t) => (
                <li key={t} className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
                  {t}
                </li>
              ))}
          </ul>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SyllabusNote courseId={s.id} studentId={d.student.id} />
          <Link
            href={`/settings/uploads?course=${s.id}`}
            className={buttonVariants({ variant: "outline", size: "sm", className: "rounded-full" })}
          >
            <Upload aria-hidden /> Update syllabus
          </Link>
          <Link
            href={`/settings/courses/${s.id}`}
            className={buttonVariants({ variant: "outline", size: "sm", className: "rounded-full" })}
          >
            <Settings aria-hidden /> Course settings
          </Link>
        </div>
      </header>

      {d.rules.length > 0 && (
        <Hideable
          id={`rules-${s.id}-${d.rules.length}`}
          className="shrink-0"
          title={`${d.rules.length} grading rule${d.rules.length === 1 ? "" : "s"} not modeled in ${s.displayName ?? s.code}`}
          detail={d.rules[0].description}
          href={`/courses/${s.id}`}
        >
          {/* One line until opened, so it never pushes the rest off screen. */}
          <details
            className="group shrink-0 rounded-lg border border-amber-500/40 bg-amber-500/5 px-3 py-1.5 text-sm"
            role="note"
          >
            <summary className="flex cursor-pointer list-none items-center gap-2 text-amber-800 dark:text-amber-300">
              <AlertTriangle className="size-4 shrink-0" aria-hidden />
              {/* On a phone: just the count and Show, on one line; the rest is a tap away. */}
              <span className="min-w-0 font-semibold max-sm:flex-1">
                {d.rules.length} grading rule{d.rules.length === 1 ? "" : "s"} not modeled
                <span className="max-sm:hidden"> — check manually</span>
              </span>
              <span className="truncate text-muted-foreground group-open:hidden max-sm:hidden">
                {d.rules[0].description}
              </span>
              <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                <span className="group-open:hidden">Show</span>
                <span className="hidden group-open:inline">Hide</span>
              </span>
            </summary>
            <ul className="mt-1.5 max-h-32 space-y-1.5 overflow-y-auto">
              {d.rules.map((r) => (
                <li key={r.id}>
                  {r.description}
                  {r.sourceQuote && (
                    <blockquote className="mt-0.5 border-l-2 pl-3 text-xs text-muted-foreground italic">
                      &ldquo;{r.sourceQuote}&rdquo;
                    </blockquote>
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs text-muted-foreground">The grades here ignore these rules.</p>
          </details>
        </Hideable>
      )}

      {s.goalState !== "chosen" && (
        <p className="shrink-0 text-xs text-muted-foreground" role="note">
          {s.goalState === "none"
            ? "You haven't chosen a goal for this course yet, so the figures below try the top letter. Choose your goal in Course settings."
            : `${s.targetGrade} is a default goal you haven't confirmed. Confirm your goal in Course settings.`}
        </p>
      )}
      <CourseWorkbench
        // The workbench keeps the target in state so you can try others; a changed saved target or scale starts it over.
        key={`${s.targetGrade}|${d.passingPercent ?? ""}|${d.input.scale?.map((e) => e.letter + e.minPercent).join(",")}`}
        courseId={s.id}
        input={d.input}
        assignments={d.assignments}
        categories={d.categories}
        targetGrade={workingTarget(s.targetGrade, d.input.scale?.[0]?.letter)}
        passingPercent={d.passingPercent}
        timeZone={d.student.timezone}
        canvasCheck={d.canvasCheck}
        canvasDay={
          d.canvasScoreSyncedAt
            ? formatDay(ymdInTz(new Date(d.canvasScoreSyncedAt), d.student.timezone), {
                month: "short",
                day: "numeric",
              })
            : null
        }
        history={d.history}
        color={s.color}
        initialTab={typeof tab === "string" ? tab : undefined}
        initialScenario={typeof scenario === "string" ? scenario : undefined}
        initialGradesOpen={grades === "1"}
        completion={{ reported: d.reported, transcriptGrade: d.transcriptGrade }}
        gpaPoints={Object.fromEntries(studentScale(db, d.student.id).map((r) => [r.letter, r.points]))}
      />
    </div>
  );
}
