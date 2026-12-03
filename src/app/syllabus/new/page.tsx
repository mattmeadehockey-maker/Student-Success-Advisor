import { ArrowLeft, KeyRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading, NoData } from "@/components/app-shell/no-data";
import { PageHeader } from "@/components/app-shell/page-header";
import { UploadForm } from "@/components/syllabus/upload-form";
import { Card, CardContent } from "@/components/ui/card";
import { getUploadFormData } from "@/lib/data/syllabus";

export const metadata: Metadata = { title: "Upload syllabus" };

export default function UploadSyllabusPage({ searchParams }: PageProps<"/syllabus/new">) {
  return (
    <>
      <Link
        href="/courses"
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> Courses
      </Link>
      <PageHeader
        title="Upload a syllabus"
        description="Claude reads the grading breakdown, assignments, dates and special rules. You review everything before it's saved."
      />
      <Suspense fallback={<Loading label="courses" />}>
        <UploadContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function UploadContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const data = await getUploadFormData();
  if (!data) return <NoData />;
  const requested = typeof sp.course === "string" ? sp.course : "";
  const defaultCourseId = data.courses.some((c) => c.id === requested) ? requested : "";

  return (
    <div className="max-w-2xl space-y-4">
      {!data.anthropicConfigured && (
        <div className="flex gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm" role="note">
          <KeyRound className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden />
          <div>
            <p className="font-medium">Reading syllabi needs an Anthropic API key.</p>
            <p className="mt-1 text-muted-foreground">
              Add <code className="rounded bg-muted px-1 py-0.5">ANTHROPIC_API_KEY</code> to{" "}
              <code className="rounded bg-muted px-1 py-0.5">.env.local</code> and restart the dev server. The README
              explains how.
            </p>
          </div>
        </div>
      )}
      <Card>
        <CardContent className="pt-2">
          <UploadForm courses={data.courses} defaultCourseId={defaultCourseId} disabled={!data.anthropicConfigured} />
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">
        The PDF is sent to Anthropic&apos;s API to be read, and stored only on this computer (in{" "}
        <code>data/uploads</code>).
      </p>
    </div>
  );
}
