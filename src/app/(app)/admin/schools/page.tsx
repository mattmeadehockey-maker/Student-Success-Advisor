import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireAdmin } from "@/shared/auth/admin";
import { db } from "@/shared/db/client";
import {
  AddAdvisorForm,
  AdvisorViewForm,
  CreateSchoolForm,
  EndLicenseForm,
  RemoveAdvisorButton,
  SchoolInviteForm,
} from "@/features/admin/school-forms";
import { listAdvisors } from "@/shared/school/advisor";
import { listSchools, studentsInSchool } from "@/shared/school/schools";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export default function AdminSchoolsPage() {
  return (
    <Suspense fallback={<Loading label="the schools" />}>
      <Schools />
    </Suspense>
  );
}

async function Schools() {
  await requireAdmin();
  const schools = listSchools(db);
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Customer schools</CardTitle>
          <CardDescription>
            A school covers the students who join with its invite code. Individual students are not tied to a school.
            Advisors see summaries and alerts for their school&apos;s students only, never chats, and only once the
            advisor view is on.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CreateSchoolForm />
        </CardContent>
      </Card>
      {schools.map((s) => {
        const advisors = listAdvisors(db, s.id);
        const students = studentsInSchool(db, s.id).length;
        return (
          <Card key={s.id}>
            <CardHeader>
              <CardTitle>{s.name}</CardTitle>
              <CardDescription>
                {s.status === "ended" ? "License ended" : s.status === "licensed" ? "Licensed" : "Free pilot"} ·{" "}
                {students} student{students === 1 ? "" : "s"} · advisor view {s.advisorViewEnabled ? "on" : "off"}
              </CardDescription>
            </CardHeader>
            {s.status !== "ended" && (
              <CardContent className="space-y-5 text-sm">
                <AdvisorViewForm schoolId={s.id} on={s.advisorViewEnabled} />
                <div className="space-y-1.5">
                  <h3 className="font-medium">Student invite codes</h3>
                  <SchoolInviteForm schoolId={s.id} />
                </div>
                <div className="space-y-1.5">
                  <h3 className="font-medium">Advisors</h3>
                  {advisors.length === 0 ? (
                    <p className="text-muted-foreground">None yet.</p>
                  ) : (
                    <ul className="space-y-1">
                      {advisors.map((a) => (
                        <li key={a.accountId} className="flex items-center gap-2">
                          {a.username}
                          <RemoveAdvisorButton accountId={a.accountId} />
                        </li>
                      ))}
                    </ul>
                  )}
                  <AddAdvisorForm schoolId={s.id} />
                </div>
                <EndLicenseForm schoolId={s.id} name={s.name} />
              </CardContent>
            )}
          </Card>
        );
      })}
    </div>
  );
}
