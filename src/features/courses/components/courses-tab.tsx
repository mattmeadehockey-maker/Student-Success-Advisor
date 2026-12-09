import Link from "next/link";
import { Suspense } from "react";
import { GradeLetter } from "@/shared/components/grade-letter";
import { StandingBadge } from "@/shared/components/standing-badge";
import { getSemesterGroups, type SemesterCourseCard } from "@/shared/data/courses";
import { officialLine } from "@/shared/lib/course-name";
import { dueLabel } from "@/shared/lib/dates";
import { formatPercent } from "@/shared/lib/format";
import { EarlierSemesters } from "@/features/data/transcript/components/earlier-semesters";
import { SemesterList, type SemesterItem } from "./semester-list";

const creditsText = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** One course as a row: where it stands, its goal and what is next. */
function CourseRow({ c, now, timezone }: { c: SemesterCourseCard; now: Date; timezone: string }) {
  return (
    <li>
      <Link
        href={`/courses/${c.id}`}
        className="group grid grid-cols-[auto_minmax(0,1fr)_7rem] items-center gap-x-4 px-1 py-3 focus-visible:outline-2 focus-visible:outline-ring sm:grid-cols-[auto_minmax(0,1fr)_7rem_6.5rem] md:grid-cols-[auto_minmax(0,1fr)_minmax(0,1.3fr)_7rem_6.5rem]"
      >
        <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: c.color }} aria-hidden />
        <div className="min-w-0">
          <div className="truncate font-medium group-hover:underline">{c.code}</div>
          <div className="truncate text-xs text-muted-foreground">{officialLine(c)}</div>
        </div>
        <div className="hidden min-w-0 truncate text-xs text-muted-foreground md:block">
          {c.nextDeadline ? (
            <>
              Next: <span className="text-foreground">{c.nextDeadline.title}</span> ·{" "}
              {dueLabel(c.nextDeadline.dueAt, now, timezone)}
            </>
          ) : (
            "Nothing scheduled"
          )}
        </div>
        <div className="flex flex-col items-end gap-0.5 text-right">
          {c.final ? (
            <GradeLetter grade={c.final.grade} className="text-lg" />
          ) : (
            <>
              <GradeLetter grade={c.current.letter} className="text-lg" />
              <div className="text-xs text-muted-foreground tabular-nums">
                {formatPercent(c.current.percent)} · goal{" "}
                {c.goalState === "none"
                  ? "not set"
                  : c.goalState === "default"
                    ? `${c.targetGrade} (default)`
                    : c.targetGrade}
              </div>
            </>
          )}
        </div>
        <StandingBadge standing={c.standing} className="hidden w-full justify-center sm:inline-flex" />
      </Link>
    </li>
  );
}

/** Gradebook's Courses tab: your courses by semester. Reads the session, so render it inside <Suspense>. */
export async function CoursesTab() {
  const { student, groups, unsorted } = await getSemesterGroups();
  const now = new Date();

  const gridFor = (cards: SemesterCourseCard[]) => (
    <ul className="divide-y rounded-[var(--radius-panel)] border bg-card px-5 shadow-[var(--shadow-box)]">
      {cards.map((c) => (
        <CourseRow key={c.id} c={c} now={now} timezone={student.timezone} />
      ))}
    </ul>
  );

  const items: SemesterItem[] = groups.map(({ semester, cards, gpa }) => ({
    id: semester.id,
    name: semester.name,
    meta: (
      <>
        {cards.length} {cards.length === 1 ? "course" : "courses"}
        {gpa.credits > 0 && ` · ${creditsText(gpa.credits)} credits`}
        {gpa.gpa !== null ? ` · Semester GPA ${gpa.gpa.toFixed(2)}` : cards.length > 0 ? " · No semester GPA yet" : ""}
      </>
    ),
    content:
      cards.length > 0 ? (
        gridFor(cards)
      ) : (
        <p className="text-sm text-muted-foreground">No courses in this semester yet. Upload a syllabus to add one.</p>
      ),
    upload: (
      <p className="text-xs text-muted-foreground">
        <Link href="/settings/connections#upload" className="font-medium underline underline-offset-4">
          Upload a syllabus
        </Link>{" "}
        (choose {semester.name} there) to add a course.
      </p>
    ),
  }));

  return (
    <>
      <SemesterList items={items} />
      <Suspense fallback={null}>
        <EarlierSemesters />
      </Suspense>
      {unsorted.length > 0 && (
        <section className="mt-4">
          <h2 className="label-caps mb-2">Not in a semester</h2>
          {gridFor(unsorted)}
        </section>
      )}
    </>
  );
}
