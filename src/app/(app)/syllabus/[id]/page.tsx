import { CheckCircle2, ExternalLink, Loader2, XCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Breadcrumb } from "@/shared/app-shell/breadcrumb";
import { Loading } from "@/shared/app-shell/no-data";
import { CourseDot } from "@/shared/components/course-chip";
import { DocActions } from "@/features/courses/syllabus/components/doc-actions";
import { ReviewWorkbench } from "@/features/courses/syllabus/components/review-workbench";
import { getSyllabusReview } from "@/features/courses/data/syllabus";

export const metadata: Metadata = { title: "Review syllabus" };

export default function ReviewSyllabusPage({ params }: PageProps<"/syllabus/[id]">) {
  return (
    <>
      <Breadcrumb trail={[{ label: "Gradebook", href: "/gradebook" }, { label: "Review syllabus" }]} />
      <Suspense fallback={<Loading label="syllabus" />}>
        <ReviewContent params={params} />
      </Suspense>
    </>
  );
}

async function ReviewContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await getSyllabusReview(id);
  if (!r) notFound();
  const { doc, course } = r;

  const header = (
    <header className="mb-3 flex shrink-0 flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Review syllabus</h1>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          {course && <CourseDot color={course.color} />}
          {course ? `${course.code} · ` : "New course · "}
          {doc.originalName}
        </p>
      </div>
      <a
        href={`/syllabus/${doc.id}/pdf`}
        target="_blank"
        rel="noopener"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        Open PDF <ExternalLink className="size-3.5" aria-hidden />
      </a>
    </header>
  );

  if (doc.status === "confirmed") {
    return (
      <>
        {header}
        <div className="flex items-center gap-3 rounded-lg border p-4 text-sm">
          <CheckCircle2 className="size-5 text-emerald-600" aria-hidden />
          <span>Imported.</span>
          {course && (
            <Link href={`/courses/${course.id}`} className="font-medium underline-offset-4 hover:underline">
              View {course.code}
            </Link>
          )}
        </div>
      </>
    );
  }

  if (doc.status === "ready" && r.draft) {
    return (
      <>
        {header}
        <ReviewWorkbench
          docId={doc.id}
          initialDraft={r.draft}
          courseLabel={course?.code ?? null}
          offer={r.offer}
          canShare={r.hasSchool}
        />
      </>
    );
  }

  const extracting = doc.status === "extracting";
  const message = extracting
    ? "This syllabus is still being read, or reading was interrupted. Refresh in a moment, or read it again."
    : (doc.error ?? "What Gemini read couldn't be loaded. Read it again.");

  return (
    <>
      {header}
      <div className="space-y-4 rounded-lg border p-5">
        <p className="flex items-start gap-2 text-sm">
          {extracting ? (
            <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-muted-foreground" aria-hidden />
          ) : (
            <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
          )}
          {message}
        </p>
        <DocActions docId={doc.id} canRetry={r.geminiConfigured} />
      </div>
    </>
  );
}
