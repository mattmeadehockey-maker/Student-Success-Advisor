import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Breadcrumb } from "@/components/app-shell/breadcrumb";
import { Loading } from "@/components/app-shell/no-data";
import { PageHeader } from "@/components/app-shell/page-header";
import { PastCourseName } from "@/components/transcript/past-course-name";
import { GRADE_TYPE_LABELS } from "@/lib/transcript/types";
import { getTranscriptHistory } from "@/lib/data/transcript";

export const metadata: Metadata = { title: "Transcript history" };

export default function TranscriptHistoryPage() {
  return (
    <>
      <Breadcrumb trail={[{ label: "Dashboard", href: "/courses" }, { label: "Transcript history" }]} />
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
  const { terms } = await getTranscriptHistory();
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
      {[...terms].reverse().map((t) => (
        <section key={t.id} aria-label={t.name} className="space-y-1.5">
          <h2 className="label-caps">{t.name}</h2>
          <ul className="divide-y overflow-hidden rounded-lg border bg-card">
            {t.courses.map((c) => (
              <li
                key={c.id}
                className="grid grid-cols-[1fr_auto] items-start gap-x-4 px-4 py-2.5 text-sm sm:grid-cols-[1fr_8rem_6rem]"
              >
                <div className="min-w-0">
                  <PastCourseName id={c.id} label={c.code} officialCode={c.officialCode} displayName={c.displayName} />
                  <p className="truncate text-xs text-muted-foreground">{c.title}</p>
                </div>
                <span className="hidden text-muted-foreground sm:block">
                  {c.gradeType === "letter" ? "" : GRADE_TYPE_LABELS[c.gradeType]}
                </span>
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
