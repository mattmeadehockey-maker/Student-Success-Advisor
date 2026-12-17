import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { requireAdvisorOf } from "@/shared/auth/guards";
import { db } from "@/shared/db/client";
import { currentDegreeReport } from "@/features/data/degree/store";
import { summarize } from "@/features/data/degree/summary";
import { NoteForm } from "@/features/institution/advising-forms";
import { Alerts, courseLine } from "@/features/institution/student-bits";
import { advisorStudents } from "@/shared/institution/advisor";
import { notesFor } from "@/shared/institution/assignments";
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
