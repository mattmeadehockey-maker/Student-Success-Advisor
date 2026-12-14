import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireAdmin } from "@/shared/auth/admin";
import { db } from "@/shared/db/client";
import { BookingLinkForm } from "@/features/admin/admin-forms";
import { SignupModeForm } from "@/features/admin/admin-forms";
import { CreateSchoolForm } from "@/features/admin/school-forms";
import { currentSignupPolicy } from "@/shared/auth/site-settings";
import { setupSteps } from "@/shared/school/capacity";
import { schoolSummaries } from "@/shared/school/attention";
import { schoolsMatch } from "@/shared/knowledge/store";
import { listSchoolSettings } from "@/shared/school/booking";
import { listSchools, individualStudentCount } from "@/shared/school/schools";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export default function AdminSchoolsPage() {
  return (
    <Suspense fallback={<Loading label="the organizations" />}>
      <Organizations />
    </Suspense>
  );
}

async function Organizations() {
  await requireAdmin();
  const schools = schoolSummaries(db);
  const individuals = individualStudentCount(db);
  const policy = currentSignupPolicy(db);
  const customers = listSchools(db);
  const other = listSchoolSettings(db).filter((row) => !customers.some((c) => schoolsMatch(c.name, row.school)));
  return (
    <div className="space-y-4">
      <Card size="sm">
        <CardHeader>
          <CardTitle>Organizations</CardTitle>
          <CardDescription className="text-xs">
            A school covers the students who join with its invite code. Advisors see summaries and alerts for their
            school&apos;s students only, never chats, and only once the advisor view is on.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="divide-y text-sm">
            {schools.map((s) => {
              const steps = setupSteps(db, s.id);
              const done = steps.filter((st) => st.done).length;
              return (
                <li key={s.id}>
                  <Link
                    href={`/admin/schools/${s.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 py-2 hover:bg-accent/50"
                  >
                    <span className="font-medium">{s.name}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {s.seatsUsed}
                      {s.seatLimit !== null ? ` of ${s.seatLimit}` : ""} students ·{" "}
                      {s.status === "ended"
                        ? "ended"
                        : s.advisorViewEnabled
                          ? "live"
                          : `setup ${done} of ${steps.length}`}
                    </span>
                  </Link>
                </li>
              );
            })}
            <li className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="font-medium">Individual students</span>
              <span className="text-muted-foreground">
                {individuals} not in a school ·{" "}
                <Link href="/admin/people?org=individual" className="underline underline-offset-2">
                  see them
                </Link>
              </span>
            </li>
          </ul>
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Add an organization</CardTitle>
        </CardHeader>
        <CardContent>
          <CreateSchoolForm />
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Who can sign up on their own</CardTitle>
          <CardDescription className="text-xs">
            Students joining a school use its invite code or school sign-in, which work in every setting except Closed.
            Choose Invite only to stop individuals joining without a code. Each school&apos;s join page is{" "}
            <code>/join/&lt;school&gt;</code>, linked from its Overview tab.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SignupModeForm mode={policy} />
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Booking pages for other schools</CardTitle>
          <CardDescription className="text-xs">
            For schools that are not organizations above, such as individual students&apos; schools. Matched to the
            school on a student&apos;s profile.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {other.map((row) => (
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
