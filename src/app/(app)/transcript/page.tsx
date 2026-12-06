import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Breadcrumb } from "@/shared/app-shell/breadcrumb";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { MismatchControls } from "@/features/data/transcript/components/mismatch-controls";
import { PastCourseName } from "@/features/data/transcript/components/past-course-name";
import { GRADE_TYPE_LABELS } from "@/features/data/transcript/types";
import { getTranscriptHistory } from "@/features/data/data/transcript";

export const metadata: Metadata = { title: "Transcript history" };

export default function TranscriptHistoryPage() {
  return (
    <>
      <Breadcrumb trail={[{ label: "Courses", href: "/courses" }, { label: "Transcript history" }]} />
      <PageHeader
        title="Transcript history"
        description="Your past semesters from your transcript. Grades here are read-only; you can give a course your own name."
      />
      <Suspense fallback={<Loading label="transcript history" />}>
        <History />
      </Suspense>
    </>
  );
}

async function History() {
  const { terms, openMismatches, overridden, summary } = await getTranscriptHistory();
  if (terms.length === 0)
    return (
      <p className="rounded-lg border p-6 text-sm">
        No transcript imported yet.{" "}
        <Link href="/settings/transcript" className="font-medium underline underline-offset-4">
          Import your transcript
        </Link>
        .
      </p>
    );
  return (
    <div className="max-w-4xl space-y-4">
      {summary && (
        <div className="rounded-lg border bg-card p-4">
          <p className="text-sm text-muted-foreground">Through your completed semesters</p>
          <p className="figure text-3xl leading-9">{summary.gpa === null ? "—" : summary.gpa.toFixed(2)}</p>
          <p className="text-sm text-muted-foreground">
            cumulative GPA · {summary.creditsEarned} credits earned · {summary.gpaCredits} credits in the GPA
          </p>
          {summary.printedGpa !== null && summary.gpa !== null && (
            <p className="mt-1 text-xs text-muted-foreground">
              {Math.abs(summary.printedGpa - summary.gpa) < 0.0101
                ? `Matches the ${summary.printedGpa.toFixed(2)} printed on your transcript.`
                : `Your transcript printed ${summary.printedGpa.toFixed(2)}; the difference comes from a value you changed or a row that was edited.`}
            </p>
          )}
        </div>
      )}
      {openMismatches > 0 && (
        <p role="status" className="rounded-lg border border-amber-500/60 p-3 text-sm">
          {openMismatches === 1 ? "1 difference" : `${openMismatches} differences`} between your transcript and the app.
          Look at the courses marked below and choose which value to keep.
        </p>
      )}
      {overridden > 0 && (
        <p className="text-sm text-muted-foreground">
          {overridden === 1 ? "1 value is" : `${overridden} values are`} using the app&apos;s number instead of the
          transcript&apos;s.
        </p>
      )}
      {[...terms].reverse().map((t) => (
        <section key={t.id} aria-label={t.name} className="space-y-1.5">
          <h2 className="label-caps">
            {t.name}
            {t.gpa !== null ? ` · GPA ${t.gpa.toFixed(2)}` : " · pass/fail, no GPA"}
            {t.cumulativeGpa !== null && ` · cumulative ${t.cumulativeGpa.toFixed(2)}`} · {t.creditsEarned} credits
          </h2>
          <ul className="divide-y overflow-hidden rounded-lg border bg-card">
            {t.courses.map((c) => (
              <li
                key={c.id}
                className="grid grid-cols-[1fr_auto] items-start gap-x-4 px-4 py-2.5 text-sm sm:grid-cols-[1fr_8rem_6rem]"
              >
                <div className="min-w-0">
                  <PastCourseName
                    id={c.id}
                    label={c.displayName ?? c.title}
                    officialTitle={c.title}
                    displayName={c.displayName}
                  />
                  <p className="truncate text-xs text-muted-foreground">{c.officialCode}</p>
                </div>
                <span className="hidden text-muted-foreground sm:block">
                  {c.gradeType === "letter" ? "" : GRADE_TYPE_LABELS[c.gradeType]}
                </span>
                {c.check && (
                  <div className="col-span-full">
                    {c.check.grade && <MismatchControls rowId={c.id} field="grade" check={c.check.grade} />}
                    {c.check.credits && <MismatchControls rowId={c.id} field="credits" check={c.check.credits} />}
                  </div>
                )}
                <span className="text-right tabular-nums">
                  <span className="font-medium">{c.grade ?? "In progress"}</span>
                  <span className="block text-xs text-muted-foreground">{c.creditsEarned} credits</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
