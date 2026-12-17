import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { requireAdvisorRole } from "@/shared/auth/guards";
import { db } from "@/shared/db/client";
import { advisorInstitutionFor, advisorStudents, officeView, MIN_GROUP } from "@/shared/institution/advisor";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export const metadata: Metadata = { title: "Advisor view" };

/** The advising office's view: a short summary and alerts for its institution's students. Never their chats. */
export default function AdvisorPage() {
  return (
    <Suspense fallback={<Loading label="the advisor view" />}>
      <AdvisorView />
    </Suspense>
  );
}

async function AdvisorView() {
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
  const rows = advisorStudents(db, institution.id);
  const office = officeView(rows);
  return (
    <>
      <PageHeader
        title="Advisor view"
        tip={`${institution.name}. Summaries and alerts only: you never see students' Advisor chats, journals, notes or files.`}
      />
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Stat label="Students" value={office.students} />
          <Stat label="With an alert" value={office.withAlerts} />
          <Stat label="Without an alert" value={office.students - office.withAlerts} />
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Across the office</CardTitle>
            <CardDescription>
              Groups of fewer than {MIN_GROUP} students are not shown, so no number points at one person.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6 text-sm sm:grid-cols-2">
            <List
              title="Most common alerts"
              empty="No alert affects three or more students."
              items={office.commonAlerts.map((a) => `${a.alert}: ${a.students}`)}
            />
            <List
              title="Courses where grades fell"
              empty="No course has three or more students whose grade fell."
              items={office.hardCourses.map((c) => `${c.course}: ${c.students} students`)}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Students</CardTitle>
            <CardDescription>Students with alerts come first.</CardDescription>
          </CardHeader>
          <CardContent>
            {rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No students are covered by {institution.name} yet. Students join with an institution invite link.
              </p>
            ) : (
              <ul className="divide-y">
                {rows.map((r) => (
                  <li key={r.studentId} className="space-y-1.5 py-3 text-sm">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-medium">{r.name}</span>
                      <span className="text-xs text-muted-foreground">{r.activity ?? "No activity data yet"}</span>
                    </div>
                    {r.alerts.length > 0 && (
                      <ul className="flex flex-wrap gap-1.5">
                        {r.alerts.map((a) => (
                          <li
                            key={a}
                            className="rounded-md bg-amber-100 px-2 py-0.5 text-xs text-amber-950 dark:bg-amber-950/60 dark:text-amber-50"
                          >
                            {a}
                          </li>
                        ))}
                      </ul>
                    )}
                    <p className="text-muted-foreground">
                      {r.courses.length === 0
                        ? "No courses added."
                        : r.courses
                            .map(
                              (c) =>
                                `${c.name}${c.letter ? ` ${c.letter}` : ""}${c.percent != null ? ` (${Math.round(c.percent)}%)` : ""}`,
                            )
                            .join(" · ")}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <CardContent className="py-4">
        <div className="text-2xl font-semibold tabular-nums">{value}</div>
        <div className="text-xs text-muted-foreground">{label}</div>
      </CardContent>
    </Card>
  );
}

function List({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  return (
    <div className="space-y-1.5">
      <h3 className="font-medium">{title}</h3>
      {items.length === 0 ? (
        <p className="text-muted-foreground">{empty}</p>
      ) : (
        <ul className="list-disc space-y-1 pl-5">
          {items.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
