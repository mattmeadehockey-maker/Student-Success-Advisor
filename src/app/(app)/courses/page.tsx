import { GradeLetter } from "@/shared/components/grade-letter";
import { officialLine } from "@/shared/lib/course-name";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { StandingBadge } from "@/shared/components/standing-badge";
import { GpaCards } from "@/features/courses/components/gpa-cards";
import { SemesterList, type SemesterItem } from "@/features/courses/components/semester-list";
import { EarlierSemesters } from "@/features/data/transcript/components/earlier-semesters";
import { getSemesterGroups, type SemesterCourseCard } from "@/shared/data/courses";
import { dueLabel } from "@/shared/lib/dates";
import { formatPercent } from "@/shared/lib/format";

export const metadata: Metadata = { title: "Courses" };

const DESCRIPTION = "Your GPA and your courses by semester. What to do next is in the Planner.";

export default function CoursesPage() {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Courses" description={DESCRIPTION} />
          <Loading label="your courses" />
        </>
      }
    >
      <CoursesContent />
    </Suspense>
  );
}

async function CoursesContent() {
  return (
    <>
      <PageHeader title="Courses" description={DESCRIPTION} />
      <Suspense fallback={<Loading label="your courses" />}>
        <Semesters />
      </Suspense>
    </>
  );
}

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
                {formatPercent(c.current.percent)} · goal {c.targetGrade}
              </div>
            </>
          )}
        </div>
        <StandingBadge standing={c.standing} className="hidden w-full justify-center sm:inline-flex" />
      </Link>
    </li>
  );
}

async function Semesters() {
  const { student, groups, unsorted, gpa } = await getSemesterGroups();
  const now = new Date();

  const gridFor = (cards: SemesterCourseCard[]) => (
    <ul className="divide-y rounded-[var(--radius-panel)] border bg-card px-5 shadow-[var(--shadow-box)]">
      {cards.map((c) => (
        <CourseRow key={c.id} c={c} now={now} timezone={student.timezone} />
      ))}
    </ul>
  );

  const items: SemesterItem[] = groups.map(({ semester, cards }) => ({
    id: semester.id,
    name: semester.name,
    courseCount: cards.length,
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
      <section
        aria-label="GPA"
        className="mb-4 rounded-[var(--radius-panel)] border bg-card p-6 shadow-[var(--shadow-box)]"
      >
        <div className="flex flex-wrap items-end gap-x-10 gap-y-2">
          <div>
            <div className="label-caps">Cumulative GPA</div>
            <div className="figure text-4xl tabular-nums">
              {gpa.cumulative && gpa.cumulative.gpa !== null ? gpa.cumulative.gpa.toFixed(2) : "—"}
            </div>
          </div>
          <div>
            <div className="label-caps">Credits earned</div>
            <div className="figure text-4xl tabular-nums">{gpa.creditsEarned ?? "—"}</div>
          </div>
          <Link href="/progress?tab=gpa" className="ml-auto text-sm font-medium text-primary hover:underline">
            GPA path and honors →
          </Link>
        </div>
        <details className="mt-4">
          <summary className="cursor-pointer text-sm text-muted-foreground">More GPA detail</summary>
          <div className="mt-3">
            <GpaCards
              latest={gpa.latest}
              completed={gpa.completed}
              cumulative={gpa.cumulative}
              creditsEarned={gpa.creditsEarned}
            />
          </div>
        </details>
      </section>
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
