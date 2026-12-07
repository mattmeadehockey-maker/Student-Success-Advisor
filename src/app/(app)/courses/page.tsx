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
import { UploadForm } from "@/features/courses/syllabus/components/upload-form";
import { ScrollArea } from "@/shared/ui/scroll-area";
import { getSemesterGroups, type SemesterCourseCard } from "@/shared/data/courses";
import { dueLabel } from "@/shared/lib/dates";
import { formatPercent } from "@/shared/lib/format";
import { anthropicConfigured } from "@/features/courses/syllabus/service";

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

/** A course's preview card: where it stands, its target, and what's next. */
function CourseCardLink({ c, now, timezone }: { c: SemesterCourseCard; now: Date; timezone: string }) {
  return (
    <Link
      href={`/courses/${c.id}`}
      className="group flex flex-col overflow-hidden rounded-md border bg-card transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-ring"
    >
      {/* The banner is the course's color, the same one used for it on the calendar. */}
      <div className="h-20 shrink-0" style={{ backgroundColor: c.color }} aria-hidden />
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-base font-bold text-primary group-hover:underline">{c.code}</h3>
            <p className="truncate text-sm text-muted-foreground">{officialLine(c)}</p>
          </div>
          <StandingBadge standing={c.standing} className="shrink-0" />
        </div>
        <div className="flex items-end justify-between gap-4">
          {c.final ? (
            <div>
              <div className="label-caps">Final</div>
              <div className="figure text-2xl leading-8">
                {c.final.grade ?? "—"}
                <span className="ml-2 text-sm font-medium text-muted-foreground">from transcript</span>
              </div>
            </div>
          ) : (
            <>
              <div>
                <div className="label-caps">Current</div>
                <div className="figure text-2xl leading-8">
                  {formatPercent(c.current.percent)}
                  <span className="ml-2 text-lg font-medium text-muted-foreground">{c.current.letter ?? ""}</span>
                </div>
              </div>
              <div className="text-right">
                <div className="label-caps">Target</div>
                <div className="figure text-2xl leading-8">{c.targetGrade}</div>
              </div>
            </>
          )}
        </div>
        <div className="mt-auto truncate border-t pt-2 text-sm">
          <span className="text-muted-foreground">Next: </span>
          {c.nextDeadline ? (
            <>
              <span className="font-bold">{c.nextDeadline.title}</span>
              <span className="text-muted-foreground"> · {dueLabel(c.nextDeadline.dueAt, now, timezone)}</span>
            </>
          ) : (
            <span className="text-muted-foreground">nothing scheduled</span>
          )}
        </div>
      </div>
    </Link>
  );
}

async function Semesters() {
  const { student, groups, unsorted, gpa } = await getSemesterGroups();
  const now = new Date();
  const configured = anthropicConfigured(student.id);

  const gridFor = (cards: SemesterCourseCard[]) => (
    <ScrollArea label="Courses" innerClassName="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-4">
      {cards.map((c) => (
        <CourseCardLink key={c.id} c={c} now={now} timezone={student.timezone} />
      ))}
    </ScrollArea>
  );

  const items: SemesterItem[] = groups.map(({ semester, cards }) => ({
    id: semester.id,
    name: semester.name,
    courseCount: cards.length,
    content:
      cards.length > 0 ? (
        gridFor(cards)
      ) : (
        <p className="text-sm text-muted-foreground">No courses in this semester yet. Upload a syllabus below.</p>
      ),
    upload: (
      <div className="rounded-md border border-dashed p-3">
        <h3 className="label-caps mb-2">Upload a syllabus to {semester.name}</h3>
        <UploadForm
          courses={cards.map((c) => ({ id: c.id, code: c.code, name: c.name }))}
          defaultCourseId=""
          semesterId={semester.id}
          disabled={!configured}
        />
        {!configured && (
          <p className="mt-2 text-xs text-muted-foreground">
            Add your free Gemini API key in{" "}
            <Link href="/settings/syllabi" className="underline underline-offset-4">
              Settings → Syllabi
            </Link>{" "}
            to read syllabi.
          </p>
        )}
      </div>
    ),
  }));

  return (
    <>
      <GpaCards
        latest={gpa.latest}
        completed={gpa.completed}
        cumulative={gpa.cumulative}
        creditsEarned={gpa.creditsEarned}
      />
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
