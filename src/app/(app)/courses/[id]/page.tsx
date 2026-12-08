import { canvasNameParts, officialLine } from "@/shared/lib/course-name";
import { AlertTriangle, FileText, Settings, Upload } from "lucide-react";
import Link from "next/link";
import { Hideable } from "@/shared/components/hideable";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Breadcrumb } from "@/shared/app-shell/breadcrumb";
import { CourseDot } from "@/shared/components/course-chip";
import { CourseWorkbench } from "@/features/courses/components/course-workbench";
import { CourseSkeleton } from "@/features/courses/components/course-skeleton";
import { buttonVariants } from "@/shared/ui/button";
import { getCourseDetail } from "@/shared/data/courses";
import { getCourseSyllabi } from "@/features/courses/data/syllabus";

export default function CoursePage({ params, searchParams }: PageProps<"/courses/[id]">) {
  return (
    <Suspense fallback={<CourseSkeleton />}>
      <CourseDetailContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/** Which syllabus this course has, or that it has none: a grade is only as good as the rules behind it. */
async function SyllabusNote({ courseId }: { courseId: string }) {
  const docs = await getCourseSyllabi(courseId);
  const latest = docs.find((d) => d.status === "confirmed") ?? docs[0];
  if (!latest)
    return (
      <span className="text-xs text-muted-foreground">
        No syllabus yet. Grades follow Canvas&apos;s assignment groups.
      </span>
    );
  return (
    <span className="flex max-w-[28rem] items-center gap-1.5 text-xs text-muted-foreground">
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
        <Link
          href="/settings/connections#uploaded"
          className="shrink-0 underline underline-offset-4 hover:text-foreground"
        >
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
  const { tab } = await searchParams;
  const d = await getCourseDetail(id);
  if (!d) notFound();
  const s = d.summary;

  return (
    <div className="flex flex-1 flex-col gap-3">
      <header className="flex shrink-0 flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Breadcrumb trail={[{ label: "Gradebook", href: "/gradebook" }, { label: s.code }]} />
          <h1 className="flex items-baseline gap-2 font-heading text-[22px] leading-tight font-semibold tracking-tight">
            <CourseDot color={s.color} className="size-3 self-center" />
            {s.code} <span className="truncate font-normal text-muted-foreground">{officialLine(s)}</span>
          </h1>
          <p className="text-[13px] text-muted-foreground">
            {[
              d.instructor,
              d.term ?? canvasNameParts(s.name)?.term,
              canvasNameParts(s.name)?.section,
              s.gradingMode === "weighted" ? "Weighted categories" : "Total points",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <SyllabusNote courseId={s.id} />
          <Link
            href={`/settings/connections?course=${s.id}#upload`}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            <Upload aria-hidden /> Update syllabus
          </Link>
          <Link href={`/settings/courses/${s.id}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
            <Settings aria-hidden /> Course settings
          </Link>
        </div>
      </header>

      {d.rules.length > 0 && (
        <Hideable id={`rules-${s.id}-${d.rules.length}`} className="shrink-0">
          {/* One line until opened, so it never pushes the rest off screen. */}
          <details
            className="group shrink-0 rounded-lg border border-amber-500/40 bg-amber-500/5 px-3 py-1.5 text-sm"
            role="note"
          >
            <summary className="flex cursor-pointer list-none items-center gap-2 text-amber-800 dark:text-amber-300">
              <AlertTriangle className="size-4 shrink-0" aria-hidden />
              <span className="min-w-0 font-semibold">
                {d.rules.length} grading rule{d.rules.length === 1 ? "" : "s"} not modeled — check manually
              </span>
              <span className="truncate text-muted-foreground group-open:hidden">{d.rules[0].description}</span>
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

      <CourseWorkbench
        // The workbench keeps the target in state so you can try others; a changed saved target or scale starts it over.
        key={`${s.targetGrade}|${d.passingPercent ?? ""}|${d.input.scale?.map((e) => e.letter + e.minPercent).join(",")}`}
        courseId={s.id}
        input={d.input}
        assignments={d.assignments}
        categories={d.categories}
        targetGrade={s.targetGrade}
        passingPercent={d.passingPercent}
        timeZone={d.student.timezone}
        canvasCurrentScore={d.canvasCurrentScore}
        history={d.history}
        color={s.color}
        initialTab={typeof tab === "string" ? tab : undefined}
      />
    </div>
  );
}
