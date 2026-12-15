import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireInstitutionAdmin } from "@/shared/auth/institution-admin";
import { db } from "@/shared/db/client";
import { BookingLinkForm } from "@/features/admin/admin-forms";
import { schoolsMatch } from "@/shared/knowledge/store";
import { upcomingSchoolDates } from "@/shared/knowledge/school-dates";
import { listSchoolSettings } from "@/shared/institution/booking";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

type Props = { params: Promise<{ id: string }> };

export default function BookingPage({ params }: Props) {
  return (
    <Suspense fallback={<Loading label="the booking page" />}>
      <Booking params={params} />
    </Suspense>
  );
}

async function Booking({ params }: Props) {
  const { institution: s } = await requireInstitutionAdmin((await params).id);
  const booking = listSchoolSettings(db).find((row) => schoolsMatch(s.name, row.school));
  const today = new Date().toISOString().slice(0, 10);
  const dates = upcomingSchoolDates(db, { institutionId: s.id, school: s.name }, today, 120, 8);
  return (
    <div className="space-y-4">
      <Card size="sm">
        <CardHeader>
          <CardTitle>Advising booking page</CardTitle>
          <CardDescription className="text-xs">
            When the Advisor suggests talking to a human advisor, the student&apos;s card opens this page after they
            copy a brief to paste into it.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <BookingLinkForm
            key={booking?.id ?? "new"}
            school={booking?.school ?? s.name}
            url={booking?.bookingUrl}
            label={booking?.bookingLabel}
          />
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Institution dates the Advisor knows</CardTitle>
          <CardDescription className="text-xs">
            Read from academic calendars in the library; the next ones go on each student&apos;s fact sheet.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm">
          {dates.length === 0 ? (
            <p className="text-muted-foreground">
              None yet. Add an academic calendar on this institution&apos;s Documents tab.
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
        </CardContent>
      </Card>
    </div>
  );
}
