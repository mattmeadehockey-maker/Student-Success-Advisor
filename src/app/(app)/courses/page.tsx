import { FileText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/components/app-shell/no-data";
import { PageHeader } from "@/components/app-shell/page-header";
import { CourseDot } from "@/components/course-chip";
import { StandingBadge } from "@/components/grades/standing-badge";
import { GpaCards } from "@/components/courses/gpa-cards";
import { SemesterList, type SemesterItem } from "@/components/courses/semester-list";
import { UploadForm } from "@/components/syllabus/upload-form";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getSemesterGroups, type CourseCard } from "@/lib/data/courses";
import { getSyllabusList } from "@/lib/data/syllabus";
import { dueLabel } from "@/lib/dates";
import { formatPercent } from "@/lib/format";
import { anthropicConfigured } from "@/lib/syllabus/service";

export const metadata: Metadata = { title: "Dashboard" };

export default function CoursesPage() {
  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Your GPA and your courses by semester. Click a semester's name to rename it, drag its handle to reorder, and upload syllabi inside it."
      />
      <Suspense fallback={<Loading label="your dashboard" />}>
        <Semesters />
      </Suspense>
    </>
  );
}

const STATUS_LABEL = {
  ready: "Ready to review",
  failed: "Couldn't be read",
  extracting: "Being read",
  confirmed: "Imported",
} as const;

/** Every syllabus uploaded: one line when closed; open by default when one needs attention. */
async function Syllabi() {
  const docs = await getSyllabusList();
  if (docs.length === 0) return null;
  const imported = docs.filter((d) => d.status === "confirmed").length;
  const waiting = docs.length - imported;
  return (
    <details
      className="group mb-3 shrink-0 rounded-sm border border-rule-strong px-3 py-1.5 text-sm"
      open={waiting > 0}
    >
      <summary className="flex cursor-pointer list-none items-center gap-2">
        <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="label-caps">Syllabi</span>
        <span className="text-muted-foreground">
          {docs.length} uploaded · {imported} imported
          {waiting > 0 && <span className="text-amber-700 dark:text-amber-400"> · {waiting} need attention</span>}
        </span>
        <span className="ml-auto shrink-0 text-xs text-muted-foreground">
          <span className="group-open:hidden">Show</span>
          <span className="hidden group-open:inline">Hide</span>
        </span>
      </summary>
      <ScrollArea label="Uploaded syllabi" className="mt-1.5">
        <ul className="divide-y">
          {docs.map((d) => (
            <li key={d.id}>
              <Link
                href={`/syllabus/${d.id}`}
                className="flex items-center gap-2 rounded-sm px-1 py-1.5 hover:bg-muted"
              >
                {d.courseColor && <CourseDot color={d.courseColor} />}
                <span className="w-20 shrink-0 font-medium">{d.courseCode ?? "New course"}</span>
                <span className="truncate">{d.originalName}</span>
                <span className="ml-auto shrink-0 text-muted-foreground">
                  {d.status === "confirmed" ? d.when : `${STATUS_LABEL[d.status]} · ${d.when}`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </ScrollArea>
    </details>
  );
}

/** A course's preview card: where it stands, its target, and what's next. */
function CourseCardLink({ c, now, timezone }: { c: CourseCard; now: Date; timezone: string }) {
  return (
    <Link href={`/courses/${c.id}`} className="group rounded-md focus-visible:outline-2 focus-visible:outline-ring">
      <Card size="sm" className="h-full transition-colors group-hover:border-rule-strong group-hover:bg-muted/30">
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <CardTitle className="flex items-center gap-2">
                <CourseDot color={c.color} className="size-2.5" />
                {c.code}
              </CardTitle>
              <p className="mt-0.5 truncate text-sm text-muted-foreground">{c.name}</p>
            </div>
            <StandingBadge standing={c.standing} />
          </div>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col justify-between gap-2">
          <div className="flex items-end justify-between gap-4">
            <div>
              <div className="label-caps">Current</div>
              <div className="figure text-[28px] leading-8">
                {formatPercent(c.current.percent)}
                <span className="ml-2 text-xl font-medium text-muted-foreground [font-variant-caps:all-small-caps]">
                  {c.current.letter ?? ""}
                </span>
              </div>
            </div>
            <div className="text-right">
              <div className="label-caps">Target</div>
              <div className="figure text-[28px] leading-8">{c.targetGrade}</div>
            </div>
          </div>
          <p className="text-sm">{c.path.short}</p>
          <div className="truncate border-t border-dotted border-rule-strong pt-2 text-sm">
            <span className="text-muted-foreground">Next: </span>
            {c.nextDeadline ? (
              <>
                <span className="font-medium">{c.nextDeadline.title}</span>
                <span className="text-muted-foreground"> · {dueLabel(c.nextDeadline.dueAt, now, timezone)}</span>
              </>
            ) : (
              <span className="text-muted-foreground">nothing scheduled</span>
            )}
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

async function Semesters() {
  const { student, groups, unsorted, gpa } = await getSemesterGroups();
  const now = new Date();
  const configured = anthropicConfigured(student.id);

  const gridFor = (cards: CourseCard[]) => (
    <ScrollArea label="Courses" innerClassName={`grid gap-3 ${cards.length <= 4 ? "grid-cols-2" : "grid-cols-3"}`}>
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
            Add your Claude API key in{" "}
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
      <GpaCards latest={gpa.latest} cumulative={gpa.cumulative} />
      <Syllabi />
      <SemesterList items={items} />
      {unsorted.length > 0 && (
        <section className="mt-4">
          <h2 className="label-caps mb-2">Not in a semester</h2>
          {gridFor(unsorted)}
        </section>
      )}
    </>
  );
}
