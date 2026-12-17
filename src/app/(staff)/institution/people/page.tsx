import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireAdministrator } from "@/shared/auth/guards";
import { db } from "@/shared/db/client";
import {
  ApproveButton,
  DeclineButton,
  InviteAdminForm,
  LeaveButton,
  LeftButton,
  RemoveStaffButton,
  RemoveStudentButton,
} from "@/features/institution/console-forms";
import { AssignForm } from "@/features/institution/advising-forms";
import { assignmentMap } from "@/shared/institution/assignments";
import { agreementOn, listInstitutionStudents } from "@/shared/institution/console-data";
import { listStaff } from "@/shared/institution/staff";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";

export const metadata: Metadata = { title: "People" };

export default function PeoplePage() {
  return (
    <Suspense fallback={<Loading label="your people" />}>
      <People />
    </Suspense>
  );
}

async function People() {
  const me = await requireAdministrator();
  const id = me.institution.id;
  const staff = listStaff(db, id);
  const waiting = staff.filter((s) => s.status === "pending");
  const advisors = staff.filter((s) => s.role === "advisor" && s.status === "active");
  const admins = staff.filter((s) => s.role === "administrator" && s.status === "active");
  const showStudents = agreementOn(db, id);
  const students = showStudents ? listInstitutionStudents(db, id) : [];
  const assigned = assignmentMap(db, id);
  const advisorOptions = staff
    .filter((s) => s.status === "active" && s.advises)
    .map((s) => ({ id: s.accountId, label: s.email }));
  return (
    <div className="space-y-4">
      <Card size="sm">
        <CardHeader>
          <CardTitle>Waiting for approval</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {waiting.length === 0 && <p className="text-muted-foreground">No one is waiting.</p>}
          {waiting.map((s) => (
            <div key={s.accountId} className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 basis-full truncate sm:flex-1 sm:basis-0">{s.email}</span>
              <ApproveButton accountId={s.accountId} />
              <DeclineButton accountId={s.accountId} />
            </div>
          ))}
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Advisors</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {advisors.length === 0 && (
            <p className="text-muted-foreground">No advisors yet. Share your advisor link: /join/{id}/advisor</p>
          )}
          {advisors.map((s) => (
            <div key={s.accountId} className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 basis-full truncate sm:flex-1 sm:basis-0">{s.email}</span>
              <RemoveStaffButton accountId={s.accountId} />
            </div>
          ))}
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Administrators</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {admins.map((s) => (
            <div key={s.accountId} className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 basis-full truncate sm:flex-1 sm:basis-0">
                {s.email} {s.isPrimary && <span className="text-xs text-muted-foreground">primary</span>}
              </span>
              {me.staff.isPrimary && !s.isPrimary && <RemoveStaffButton accountId={s.accountId} />}
            </div>
          ))}
          {me.staff.isPrimary && <InviteAdminForm />}
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Students</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {!showStudents && (
            <p className="text-muted-foreground">
              Names appear here once your data agreement is signed. We&apos;ll tell you when that is done.
            </p>
          )}
          {showStudents && students.length === 0 && (
            <p className="text-muted-foreground">No students have joined yet.</p>
          )}
          {students.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 basis-full truncate sm:flex-1 sm:basis-0">
                {s.name}{" "}
                <span className="text-xs text-muted-foreground">
                  {s.email}
                  {s.onLeave ? " · on leave" : ""}
                </span>
              </span>
              <AssignForm studentId={s.id} advisorId={assigned.get(s.id) ?? ""} advisors={advisorOptions} />
              <LeaveButton studentId={s.id} on={!s.onLeave} />
              <LeftButton studentId={s.id} />
              <RemoveStudentButton studentId={s.id} />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
