import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { requireAdvisorRole } from "@/shared/auth/guards";
import { db } from "@/shared/db/client";
import Link from "next/link";
import { advisorInstitutionFor, advisorStudents } from "@/shared/institution/advisor";
import { assignedStudentIds } from "@/shared/institution/assignments";
import { Alerts, courseLine } from "@/features/institution/student-bits";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export const metadata: Metadata = { title: "My students" };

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
  const rows = advisorStudents(db, institution.id, assignedStudentIds(db, me.accountId));
  return (
    <>
      <PageHeader
        title="My students"
        tip={`${institution.name}. Summaries and alerts only: you never see students' Advisor chats, journals, or files.`}
      />
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Your students will appear once your administrator assigns them to you.
        </p>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>{rows.length} students</CardTitle>
            <CardDescription>Students with alerts come first.</CardDescription>
          </CardHeader>
          <CardContent>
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
                  <Alerts alerts={r.alerts} />
                  <p className="text-muted-foreground">{courseLine(r)}</p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </>
  );
}
