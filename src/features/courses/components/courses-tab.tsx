import Link from "next/link";
import { Suspense } from "react";
import { CheckCircle2, Minus, TrendingDown, TrendingUp } from "lucide-react";
import { changeWords, gradeChange } from "@/features/courses/lib/grade-change";
import { cn } from "@/shared/lib/utils";
import { StandingBadge } from "@/shared/components/standing-badge";
import { getSemesterGroups, type SemesterCourseCard } from "@/shared/data/courses";
import { officialLine } from "@/shared/lib/course-name";
import { dueLabel } from "@/shared/lib/dates";
import { formatPercent } from "@/shared/lib/format";
import { EarlierSemesters } from "@/features/data/transcript/components/earlier-semesters";
import { SemesterList, type SemesterItem } from "./semester-list";

const creditsText = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

const goalWords = (c: SemesterCourseCard) =>
  c.goalState === "none"
    ? "No goal yet"
    : c.goalState === "default"
      ? `Goal ${c.targetGrade} (default)`
      : `Goal ${c.targetGrade}`;

/** One course as a card: its grade up front, where that leaves the goal, the trend and what is due next. */
function CourseCard({ c, now, timezone }: { c: SemesterCourseCard; now: Date; timezone: string }) {
  const finished = c.final !== null;
  const letter = finished ? c.final!.grade : c.current.letter;
  const change = gradeChange(c.history);
  return (
    <li className="min-w-0">
      <Link
        href={`/courses/${c.id}`}
        className="group relative flex h-full flex-col overflow-hidden rounded-2xl border bg-card p-5 pl-6 shadow-[var(--shadow-box)] transition-colors hover:border-rule-strong focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="absolute inset-y-0 left-0 w-1" style={{ backgroundColor: c.color }} aria-hidden />
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate font-semibold group-hover:underline">{c.code}</div>
            <div className="truncate text-xs text-muted-foreground">
              {[officialLine(c), c.gradedCredits != null ? `${creditsText(c.gradedCredits)} cr` : null]
                .filter(Boolean)
                .join(" · ")}
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-baseline gap-3">
          <span className="text-4xl font-semibold tracking-tight">{letter ?? "—"}</span>
          {finished ? (
            <span className="flex items-center gap-1 text-sm text-muted-foreground">
              <CheckCircle2 className="size-4 text-emerald-600" aria-hidden />
              Completed and graded
            </span>
          ) : (
            <span className="figure text-2xl text-muted-foreground">{formatPercent(c.current.percent)}</span>
          )}
        </div>
        {finished && (
          <p className="mt-1 text-xs text-muted-foreground">
            {c.final!.source === "reported"
              ? `Final grade you reported${c.final!.percent != null ? ` · ${formatPercent(c.final!.percent)}` : ""} · calculated ${formatPercent(c.current.percent)}`
              : "Final grade from your transcript"}
          </p>
        )}
        {!finished && change && (
          <p
            className={cn(
              "mt-1 flex items-center gap-1 text-xs tabular-nums",
              change.direction === "up" && "text-emerald-700 dark:text-emerald-400",
              change.direction === "down" && "text-destructive",
              change.direction === "steady" && "text-muted-foreground",
            )}
          >
            {change.direction === "up" ? (
              <TrendingUp className="size-3.5" aria-hidden />
            ) : change.direction === "down" ? (
              <TrendingDown className="size-3.5" aria-hidden />
            ) : (
              <Minus className="size-3.5" aria-hidden />
            )}
            {changeWords(change)}
          </p>
        )}

        {!finished && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-medium">{goalWords(c)}</span>
            <StandingBadge standing={c.standing} />
          </div>
        )}
        {!finished && c.goalState !== "none" && <p className="mt-1.5 text-xs text-muted-foreground">{c.path.short}</p>}
        {c.provisional && (
          <p
            className="mt-2 text-xs text-muted-foreground"
            title="Weights and drop rules come from Canvas until you add your syllabus."
          >
            <span className="rounded-full border border-dashed px-2 py-0.5">From Canvas</span> Add the syllabus to
            confirm.
          </p>
        )}

        <div className="mt-auto pt-4">
          <div className="border-t pt-3 text-xs text-muted-foreground">
            {c.nextDeadline ? (
              <>
                Next · <span className="text-foreground">{c.nextDeadline.title}</span> ·{" "}
                {dueLabel(c.nextDeadline.dueAt, now, timezone)}
              </>
            ) : (
              "Nothing due"
            )}
          </div>
        </div>
      </Link>
    </li>
  );
}

/** Gradebook's Courses tab: your courses by semester. Reads the session, so render it inside <Suspense>. */
export async function CoursesTab() {
  const { student, groups, unsorted } = await getSemesterGroups();
  const now = new Date();

  const gridFor = (cards: SemesterCourseCard[]) => (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {cards.map((c) => (
        <CourseCard key={c.id} c={c} now={now} timezone={student.timezone} />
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
        <p className="text-sm text-muted-foreground">No courses in this semester yet.</p>
      ),
    upload: (
      <p className="text-xs text-muted-foreground">
        <Link href="/settings/uploads" className="font-medium underline underline-offset-4">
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
