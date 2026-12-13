import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireAdmin } from "@/shared/auth/admin";
import { db } from "@/shared/db/client";
import {
  AddAdvisorForm,
  AdvisorViewForm,
  CapacityForm,
  CreateSchoolForm,
  EndLicenseForm,
  RemoveAdvisorButton,
  SchoolAiKeyForm,
  SsoForm,
  SchoolInviteForm,
} from "@/features/admin/school-forms";
import { capacityOf, setupSteps } from "@/shared/school/capacity";
import { connectionInfo } from "@/shared/school/connections";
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
        const cap = capacityOf(db, s.id);
        const steps = setupSteps(db, s.id);
        const aiKey = connectionInfo(db, s.id, "gemini");
        const sso = connectionInfo(db, s.id, "sso");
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
                <div className="space-y-1.5">
                  <h3 className="font-medium">Setup checklist</h3>
                  <ul className="space-y-0.5">
                    {steps.map((st) => (
                      <li key={st.id} className={st.done ? "text-foreground" : "text-muted-foreground"}>
                        {st.done ? "✓" : "○"} {st.label}
                        {st.optional && !st.done ? " (optional)" : ""}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-1.5">
                  <h3 className="font-medium">Seats</h3>
                  <p className="text-muted-foreground">
                    {cap.used} used{cap.limit !== null ? ` of ${cap.limit}` : ", no limit set"}
                    {cap.full ? ". Full: new sign-ups with this school's codes are refused." : ""}
                    {!cap.full && cap.nearLimit ? ". Nearly full." : ""}
                  </p>
                  <CapacityForm schoolId={s.id} seatLimit={s.seatLimit} emailDomains={s.emailDomains} />
                </div>
                <div className="space-y-1.5">
                  <h3 className="font-medium">School sign-in (Microsoft)</h3>
                  <SsoForm
                    schoolId={s.id}
                    redirect={`${(process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "")}/sso/callback`}
                    info={
                      sso
                        ? {
                            tenantId: String(sso.config.tenantId ?? ""),
                            clientId: String(sso.config.clientId ?? ""),
                            advisorGroupId: String(sso.config.advisorGroupId ?? ""),
                            secretSet: sso.secretSet,
                            status: sso.status,
                          }
                        : null
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <h3 className="font-medium">School AI key</h3>
                  <p className="text-muted-foreground">
                    Students use this key after their own and before the site&apos;s, within the monthly allowance.
                  </p>
                  <SchoolAiKeyForm schoolId={s.id} keySet={!!aiKey?.secretSet} monthlyCap={s.aiMonthlyCapPerStudent} />
                </div>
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
