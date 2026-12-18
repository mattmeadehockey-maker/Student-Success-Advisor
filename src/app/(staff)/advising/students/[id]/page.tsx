import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { requireAdvisorOf } from "@/shared/auth/guards";
import { db } from "@/shared/db/client";
import { currentDegreeReport } from "@/features/data/degree/store";
import { summarize } from "@/features/data/degree/summary";
import { AskStudentsForm } from "@/features/institution/ask-students-form";
import { NoteForm, TaskForm, WithdrawTaskButton } from "@/features/institution/advising-forms";
import { Alerts, courseLine } from "@/features/institution/student-bits";
import { advisorStudents } from "@/shared/institution/advisor";
import { sharedItemsFor } from "@/shared/institution/announcements";
import { groupsOfStudent } from "@/shared/institution/groups";
import { notesFor } from "@/shared/institution/assignments";
import { tasksForAdvisor } from "@/shared/institution/tasks";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export const metadata: Metadata = { title: "Student" };

type Props = { params: Promise<{ id: string }> };

export default function StudentPage({ params }: Props) {
  return (
    <Suspense fallback={<Loading label="the student" />}>
      <Student params={params} />
    </Suspense>
  );
}

const fmt = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

/** One assigned student, in sections: now, degree progress, your notes. Anyone but their current advisor gets a 404. */
async function Student({ params }: Props) {
  const { id } = await params;
  const me = await requireAdvisorOf(id);
  const row = advisorStudents(db, me.institution.id, [id])[0];
  if (!row) return null;
  const degree = currentDegreeReport(db, id);
  const sum = degree ? summarize(degree.progressJson) : null;
  const notes = notesFor(db, id);
  const tasks = tasksForAdvisor(db, me.accountId, { studentId: id });
  const shared = sharedItemsFor(db, id);
  const groups = groupsOfStudent(db, id);
  return (
    <>
      <PageHeader
        title={row.name}
        tip="Summaries only. You never see this student's Advisor chats, journal or files."
      />
      <p className="mb-3 text-sm">
        <Link href="/advising" className="underline underline-offset-4">
          Back to my students
        </Link>
      </p>
      <div className="space-y-4">
        <Card size="sm">
          <CardHeader>
            <CardTitle>Now</CardTitle>
            <CardDescription className="text-xs">{row.activity ?? "No activity data yet"}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {groups.length > 0 && <p className="text-xs text-muted-foreground">Groups: {groups.join(", ")}</p>}
            <Alerts alerts={row.alerts} />
            <p>{courseLine(row)}</p>
            <p className="text-muted-foreground">{row.missing} missing assignments</p>
          </CardContent>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardTitle>Degree progress</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {sum ? (
              <p>
                {sum.counts.satisfied} of {sum.total} requirements done, {sum.counts["in-progress"]} in progress,{" "}
                {sum.counts["not-satisfied"]} still to do.
              </p>
            ) : (
              <p className="text-muted-foreground">This student hasn&apos;t added a degree report.</p>
            )}
          </CardContent>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardTitle>Shared with you</CardTitle>
            <CardDescription className="text-xs">What {row.name} chose to share, newest first.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {shared.length === 0 && <p className="text-muted-foreground">Nothing shared yet.</p>}
            {shared.map((i) => (
              <div key={i.id} className="border-b pb-2 last:border-0">
                <p className="font-medium">{i.title}</p>
                <p className="whitespace-pre-line">{i.body}</p>
                <p className="text-xs text-muted-foreground">
                  Shared by {row.name} on {fmt(i.sharedAt)}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardTitle>Ask about {row.name}</CardTitle>
            <CardDescription className="text-xs">
              The AI sees only the summary above, never chats, journal, notes or files. Your questions are recorded.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AskStudentsForm studentId={id} placeholder={`What should I raise with ${row.name}?`} />
          </CardContent>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardTitle>Tasks</CardTitle>
            <CardDescription className="text-xs">
              A short to-do {row.name} sees and marks done. It is not graded or part of any record.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <TaskForm studentId={id} />
            {tasks.length === 0 && <p className="text-muted-foreground">No tasks yet.</p>}
            {tasks.map((t) => (
              <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2">
                <div className="min-w-0">
                  <p className={t.doneAt ? "text-muted-foreground line-through" : undefined}>{t.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {t.doneAt ? `Done ${fmt(t.doneAt)}` : t.overdue ? "Overdue" : "Open"}
                    {t.dueOn ? ` · due ${t.dueOn}` : ""}
                  </p>
                </div>
                {!t.doneAt && <WithdrawTaskButton studentId={id} taskId={t.id} />}
              </div>
            ))}
          </CardContent>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardTitle>Your notes</CardTitle>
            <CardDescription className="text-xs">
              Only advisors assigned to {row.name} can see these. {row.name} can&apos;t.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <NoteForm studentId={id} />
            {notes.map((n) => (
              <div key={n.id} className="border-t pt-2">
                <p className="whitespace-pre-line">{n.body}</p>
                <p className="text-xs text-muted-foreground">
                  {n.author}, {fmt(n.createdAt)}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
