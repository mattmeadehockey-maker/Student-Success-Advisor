import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { getCurrentStudent } from "@/shared/data/courses";
import { isVisitorDemoActive } from "@/shared/data/demo";
import { SampleFiles } from "@/features/files/components/sample-files";
import { FilesDrop } from "@/features/files/components/files-drop";
import { FileList } from "@/features/files/components/file-list";
import { listAllFiles } from "@/features/files/list";
import { asc, eq } from "drizzle-orm";
import { db } from "@/shared/db/client";
import { courses } from "@/shared/db/schema";
import { geminiConfigured, geminiStatus } from "@/shared/gemini/config";
import { onboardingSummary } from "@/features/home/lib/onboarding";
import { ScoresCard } from "@/features/files/components/scores-card";

export const metadata: Metadata = { title: "Files" };

/** Files: one place to drop a syllabus, a transcript, school policies, a handbook or degree requirements. */
export default function FilesPage() {
  return (
    <>
      <PageHeader
        title="Files"
        tip="Drop any PDF here. Syllabi and transcripts go to their usual check; everything else is kept private for your Advisor."
      />
      <Suspense fallback={<Loading label="your files" />}>
        <FilesContent />
      </Suspense>
    </>
  );
}

async function FilesContent() {
  if (await isVisitorDemoActive()) return <SampleFiles />;
  const student = await getCurrentStudent();
  if (!student) return null;
  const items = listAllFiles(student.id);
  const ownCourses = db
    .select({ id: courses.id, code: courses.code })
    .from(courses)
    .where(eq(courses.studentId, student.id))
    .orderBy(asc(courses.code))
    .all();
  const hosted = ["hosted", "school"].includes(geminiStatus(student.id).source);
  return (
    <div className="max-w-3xl space-y-6">
      <ScoresCard courses={onboardingSummary(db, student.id).courses} pictures={geminiConfigured(student.id)} />
      <FilesDrop />
      <FileList items={items} hosted={hosted} timeZone={student.timezone} courses={ownCourses} />
    </div>
  );
}
