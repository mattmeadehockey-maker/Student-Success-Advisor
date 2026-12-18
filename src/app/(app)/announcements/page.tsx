import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { announcementsFor } from "@/shared/institution/announcements";
import { tasksForStudent } from "@/shared/institution/tasks";
import { StudentTasks } from "@/features/institution/student-tasks";
import { ymdInTz } from "@/shared/lib/dates";

export const metadata: Metadata = { title: "Announcements" };

export default function AnnouncementsPage() {
  return (
    <Suspense fallback={<Loading label="announcements" />}>
      <All />
    </Suspense>
  );
}

async function All() {
  const student = await getCurrentStudent();
  const list = announcementsFor(db, student.id);
  const tasks = tasksForStudent(db, student.id);
  const today = ymdInTz(new Date(), student.timezone);
  return (
    <>
      <PageHeader title="Announcements" tip="Messages and tasks from your advising office." />
      {tasks.length > 0 && (
        <section aria-label="Tasks from your advisor" className="mb-5 max-w-2xl rounded-lg border p-3">
          <h2 className="mb-2 text-sm font-semibold">Tasks from your academic advisor</h2>
          <StudentTasks
            tasks={tasks.map((t) => ({
              id: t.id,
              title: t.title,
              dueOn: t.dueOn,
              from: t.from,
              done: !!t.doneAt,
              overdue: !t.doneAt && !!t.dueOn && t.dueOn < today,
            }))}
          />
        </section>
      )}
      {list.length === 0 && <p className="text-sm text-muted-foreground">Nothing yet.</p>}
      <ul className="max-w-2xl space-y-3">
        {list.map((a) => (
          <li key={a.id} className="rounded-lg border p-3 text-sm">
            {a.title && <p className="font-medium">{a.title}</p>}
            <p className="whitespace-pre-line">{a.body}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {a.from}, {a.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}
