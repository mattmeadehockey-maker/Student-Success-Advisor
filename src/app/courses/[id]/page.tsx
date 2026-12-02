import { AlertTriangle, ArrowLeft, Upload } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Loading } from "@/components/app-shell/no-data";
import { CourseDot } from "@/components/course-chip";
import { CourseWorkbench } from "@/components/courses/course-workbench";
import { GradeChart } from "@/components/courses/grade-chart";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCourseDetail } from "@/lib/data/courses";

export default function CoursePage({ params }: PageProps<"/courses/[id]">) {
  return (
    <>
      <Link href="/courses" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Courses
      </Link>
      <Suspense fallback={<Loading label="course" />}>
        <CourseDetailContent params={params} />
      </Suspense>
    </>
  );
}

async function CourseDetailContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await getCourseDetail(id);
  if (!d) notFound();
  const s = d.summary;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-semibold tracking-tight">
            <CourseDot color={s.color} className="size-3" />
            {s.code} <span className="font-normal text-muted-foreground">{s.name}</span>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {[d.instructor, d.term, s.gradingMode === "weighted" ? "Weighted categories" : "Total points"]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <Link href={`/syllabus/new?course=${s.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
          <Upload aria-hidden /> Upload syllabus
        </Link>
      </header>

      {d.rules.length > 0 && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4" role="note">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-800 dark:text-amber-300">
            <AlertTriangle className="size-4" aria-hidden />
            Not modeled — check manually
          </div>
          <ul className="space-y-2 text-sm">
            {d.rules.map((r) => (
              <li key={r.id}>
                {r.description}
                {r.sourceQuote && (
                  <blockquote className="mt-1 border-l-2 pl-3 text-xs text-muted-foreground italic">
                    &ldquo;{r.sourceQuote}&rdquo;
                  </blockquote>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">The grades below ignore these rules.</p>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Current grade over time</CardTitle>
        </CardHeader>
        <CardContent>
          <GradeChart
            points={d.history}
            color={s.color}
            targetPercent={s.targetPercent}
            timeZone={d.student.timezone}
            height={200}
            showAxes
          />
        </CardContent>
      </Card>

      <CourseWorkbench
        input={d.input}
        assignments={d.assignments}
        categories={d.categories}
        targetGrade={s.targetGrade}
        timeZone={d.student.timezone}
        canvasCurrentScore={d.canvasCurrentScore}
      />
    </div>
  );
}
