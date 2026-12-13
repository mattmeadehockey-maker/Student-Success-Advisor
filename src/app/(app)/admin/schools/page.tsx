import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireAdmin } from "@/shared/auth/admin";
import { db } from "@/shared/db/client";
import { BookingLinkForm } from "@/features/admin/admin-forms";
import {
  AddAdvisorForm,
  AdvisorViewForm,
  CapacityForm,
  CreateSchoolForm,
  EndLicenseForm,
  RemoveAdvisorButton,
  SchoolAiKeyForm,
  SchoolInviteForm,
} from "@/features/admin/school-forms";
import { CanvasSettings, SsoSettings, WorkdaySettings } from "@/features/school-setup/forms";
import { SetupLinkForm } from "@/features/school-setup/link-form";
import { capacityOf, setupSteps } from "@/shared/school/capacity";
import { connectionInfo } from "@/shared/school/connections";
import { listSchoolSettings } from "@/shared/school/booking";
import { schoolsMatch } from "@/shared/knowledge/store";
import { upcomingSchoolDates } from "@/shared/knowledge/school-dates";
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
  const settings = listSchoolSettings(db);
  const today = new Date().toISOString().slice(0, 10);
  const otherSettings = settings.filter((row) => !schools.some((sc) => schoolsMatch(sc.name, row.school)));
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
        const doneCount = steps.filter((st) => st.done).length;
        const aiKey = connectionInfo(db, s.id, "gemini");
        const sso = connectionInfo(db, s.id, "sso");
        const canvas = connectionInfo(db, s.id, "canvas");
        const wd = connectionInfo(db, s.id, "workday");
        const booking = settings.find((row) => schoolsMatch(s.name, row.school));
        const dates = upcomingSchoolDates(db, s.name, today, 120, 8);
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
                  <h3 className="font-medium">
                    Setup checklist ({doneCount} of {steps.length})
                  </h3>
                  <ul className="space-y-0.5">
                    {steps.map((st) => (
                      <li key={st.id} className={st.done ? "text-foreground" : "text-muted-foreground"}>
                        {st.done ? "✓" : "○"} {st.label}
                        {st.optional && !st.done ? " (optional)" : ""}
                      </li>
                    ))}
                  </ul>
                </div>
                <details open={!steps.find((st) => st.id === "live")?.done} className="space-y-5">
                  <summary className="cursor-pointer font-medium">Settings, invites and advisors</summary>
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
                    <p className="text-xs text-muted-foreground">
                      Redirect address for the school&apos;s app registration:{" "}
                      <code className="select-all">{`${(process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "")}/sso/callback`}</code>
                    </p>
                    <SsoSettings
                      who={{ schoolId: s.id }}
                      current={
                        sso
                          ? {
                              tenantId: String(sso.config.tenantId ?? ""),
                              clientId: String(sso.config.clientId ?? ""),
                              advisorGroupId: String(sso.config.advisorGroupId ?? ""),
                              secretSet: sso.secretSet,
                            }
                          : null
                      }
                    />
                    <p className="text-xs text-muted-foreground">Status: {sso?.status ?? "not set up"}</p>
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-medium">Canvas address</h3>
                    <CanvasSettings who={{ schoolId: s.id }} baseUrl={String(canvas?.config.baseUrl ?? "")} />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-medium">Workday report</h3>
                    <WorkdaySettings
                      who={{ schoolId: s.id }}
                      current={
                        wd
                          ? {
                              reportUrl: String(wd.config.reportUrl ?? ""),
                              username: String(wd.config.username ?? ""),
                              studentParam: String(wd.config.studentParam ?? "Student"),
                              secretSet: wd.secretSet,
                              status: wd.status,
                            }
                          : null
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-medium">Let the school&apos;s IT enter these themselves</h3>
                    <SetupLinkForm schoolId={s.id} />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-medium">School AI key</h3>
                    <p className="text-muted-foreground">
                      Students use this key after their own and before the site&apos;s, within the monthly allowance.
                    </p>
                    <SchoolAiKeyForm
                      schoolId={s.id}
                      keySet={!!aiKey?.secretSet}
                      monthlyCap={s.aiMonthlyCapPerStudent}
                    />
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
                  <div className="space-y-1.5">
                    <h3 className="font-medium">Advising booking page</h3>
                    <p className="text-muted-foreground">
                      When the Advisor suggests talking to a human advisor, the student&apos;s card opens this page
                      after they copy a brief to paste into it.
                    </p>
                    <BookingLinkForm
                      key={booking?.id ?? "new"}
                      school={booking?.school ?? s.name}
                      url={booking?.bookingUrl}
                      label={booking?.bookingLabel}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-medium">School dates the Advisor knows</h3>
                    {dates.length === 0 ? (
                      <p className="text-muted-foreground">
                        None yet. Dates are read from academic calendars added in Admin &rarr; Library.
                      </p>
                    ) : (
                      <ul className="divide-y">
                        {dates.map((d) => (
                          <li key={`${d.date}-${d.title}`} className="flex justify-between gap-3 py-1">
                            <span>{d.title}</span>
                            <span className="tabular-nums text-muted-foreground">
                              {d.date}
                              {d.endDate ? ` to ${d.endDate}` : ""}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <EndLicenseForm schoolId={s.id} name={s.name} />
                </details>
              </CardContent>
            )}
          </Card>
        );
      })}
      <Card>
        <CardHeader>
          <CardTitle>Booking pages for other schools</CardTitle>
          <CardDescription>
            For schools that are not customers above, such as individual students&apos; schools. Matched to the school
            on a student&apos;s profile.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {otherSettings.map((row) => (
            <BookingLinkForm key={row.id} school={row.school} url={row.bookingUrl} label={row.bookingLabel} />
          ))}
          <div>
            <p className="mb-1 text-xs text-muted-foreground">Add a school</p>
            <BookingLinkForm />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
