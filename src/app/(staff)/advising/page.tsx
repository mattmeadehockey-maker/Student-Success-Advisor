import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { requireAdvisorRole } from "@/shared/auth/guards";
import { db } from "@/shared/db/client";
import Link from "next/link";
import { advisorInstitutionFor, advisorStudents } from "@/shared/institution/advisor";
import { groupNamesByStudent, listGroups } from "@/shared/institution/groups";
import { assignedStudentIds } from "@/shared/institution/assignments";
import { tasksForAdvisor } from "@/shared/institution/tasks";
import { AskStudentsForm } from "@/features/institution/ask-students-form";
import { Alerts, courseLine } from "@/features/institution/student-bits";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export const metadata: Metadata = { title: "My students" };

/** The advising office's view: a short summary and alerts for its institution's students. Never their chats. */
export default function AdvisorPage({ searchParams }: { searchParams: Promise<{ group?: string }> }) {
  return (
    <Suspense fallback={<Loading label="the advisor view" />}>
      <AdvisorView searchParams={searchParams} />
    </Suspense>
  );
}

async function AdvisorView({ searchParams }: { searchParams: Promise<{ group?: string }> }) {
  const wanted = (await searchParams).group ?? "";
  const me = await requireAdvisorRole();
  // Student information shows only once the Owner has ticked the data agreement for this institution.
  const institution = advisorInstitutionFor(db, me.accountId);
  if (!institution)
    return (
      <>
        <PageHeader title="My students" tip={me.institution.name} />
        <p className="text-sm text-muted-foreground">
          Your students will appear here once {me.institution.name}&apos;s data agreement with Student Success Advisor
          is in place.
        </p>
      </>
    );
  const labels = groupNamesByStudent(db, institution.id);
  const all = advisorStudents(db, institution.id, assignedStudentIds(db, me.accountId));
  const chips = [...new Set(all.flatMap((r) => labels.get(r.studentId) ?? []))].sort();
  const rows = wanted ? all.filter((r) => labels.get(r.studentId)?.includes(wanted)) : all;
  const liaised = listGroups(db, institution.id).filter((g) => g.liaisonAccountId === me.accountId);
  const openTasks = tasksForAdvisor(db, me.accountId).filter((t) => !t.doneAt);
  const needs = rows.filter((r) => r.alerts.length > 0);
  const fine = rows.filter((r) => r.alerts.length === 0);
  return (
    <>
      <PageHeader
        title="My students"
        tip={`${institution.name}. Summaries and alerts only: you never see students' Advisor chats, journals, or files.`}
      />
      {(chips.length > 0 || liaised.length > 0) && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5 text-xs">
          {chips.length > 0 && (
            <Link href="/advising" className="rounded-full border px-2.5 py-0.5">
              All
            </Link>
          )}
          {chips.map((c) => (
            <Link
              key={c}
              href={`/advising?group=${encodeURIComponent(c)}`}
              aria-current={wanted === c}
              className="rounded-full border px-2.5 py-0.5 aria-[current=true]:bg-primary aria-[current=true]:text-primary-foreground"
            >
              {c}
            </Link>
          ))}
          {liaised.map((g) => (
            <Link key={g.id} href={`/advising/groups/${g.id}`} className="underline underline-offset-4">
              Group page: {g.name}
            </Link>
          ))}
        </div>
      )}
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Your students will appear once your administrator assigns them to you.
        </p>
      ) : (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Ask about my students</CardTitle>
              <CardDescription>
                For example: which of my students are below their goal? The AI sees only the summaries on this page.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <AskStudentsForm placeholder="Which of my students should I check in with this week?" />
            </CardContent>
          </Card>
          {openTasks.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Open tasks ({openTasks.length})</CardTitle>
                <CardDescription>Tasks you gave that are not done yet. Overdue first.</CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="divide-y text-sm">
                  {openTasks.slice(0, 8).map((t) => (
                    <li key={t.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                      <span className="min-w-0">
                        <Link
                          href={`/advising/students/${t.studentId}`}
                          className="font-medium underline-offset-4 hover:underline"
                        >
                          {t.student}
                        </Link>
                        : {t.title}
                      </span>
                      <span className={t.overdue ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
                        {t.overdue ? "Overdue" : t.dueOn ? `Due ${t.dueOn}` : "No due date"}
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
          <StudentCard
            title={`Needs attention (${needs.length})`}
            description="Students with an alert, most urgent first."
            rows={needs}
            labels={labels}
            empty="No student has an alert right now."
          />
          <StudentCard
            title={`Doing fine (${fine.length})`}
            description="No alerts. The full list is one click away on each card."
            rows={fine}
            labels={labels}
            empty="Everyone has an alert right now."
          />
        </div>
      )}
    </>
  );
}

type Row = ReturnType<typeof advisorStudents>[number];

function StudentCard({
  title,
  description,
  rows,
  labels,
  empty,
}: {
  title: string;
  description: string;
  rows: Row[];
  labels: Map<string, string[]>;
  empty: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{empty}</p>
        ) : (
          <ul className="divide-y">
            {rows.map((r) => (
              <li key={r.studentId} className="space-y-1.5 py-3 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Link
                    href={`/advising/students/${r.studentId}`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {r.name}
                  </Link>
                  <span className="text-xs text-muted-foreground">{r.activity ?? "No activity data yet"}</span>
                </div>
                {(labels.get(r.studentId) ?? []).length > 0 && (
                  <p className="text-xs text-muted-foreground">{labels.get(r.studentId)!.join(", ")}</p>
                )}
                <Alerts alerts={r.alerts} />
                <p className="text-muted-foreground">{courseLine(r)}</p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
