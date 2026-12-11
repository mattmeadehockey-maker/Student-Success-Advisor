import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { getCurrentStudent } from "@/shared/data/courses";
import { isVisitorDemoActive } from "@/shared/data/demo";
import { buttonVariants } from "@/shared/ui/button";
import { FilesDrop } from "@/features/files/components/files-drop";
import { FileList } from "@/features/files/components/file-list";
import { listAllFiles } from "@/features/files/list";
import { asc, eq } from "drizzle-orm";
import { db } from "@/shared/db/client";
import { courses } from "@/shared/db/schema";
import { geminiStatus } from "@/shared/gemini/config";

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
  if (await isVisitorDemoActive())
    return (
      <div className="max-w-xl space-y-3 rounded-xl border bg-card p-5 text-sm">
        <p className="font-medium">Files are for real accounts</p>
        <p className="text-muted-foreground">
          With an account you drop a syllabus, a transcript, your school&apos;s policies or your degree requirements
          here. Syllabi and transcripts are read for you; the rest your Advisor can search.
        </p>
        <Link href="/signup" className={buttonVariants({ size: "sm" })}>
          Create an account
        </Link>
      </div>
    );
  const student = await getCurrentStudent();
  if (!student) return null;
  const items = listAllFiles(student.id);
  const ownCourses = db
    .select({ id: courses.id, code: courses.code })
    .from(courses)
    .where(eq(courses.studentId, student.id))
    .orderBy(asc(courses.code))
    .all();
  const hosted = geminiStatus(student.id).source === "hosted";
  return (
    <div className="max-w-3xl space-y-6">
      <FilesDrop />
      <FileList items={items} hosted={hosted} timeZone={student.timezone} courses={ownCourses} />
    </div>
  );
}
