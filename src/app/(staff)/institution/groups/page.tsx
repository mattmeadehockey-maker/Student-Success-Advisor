import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireAdministrator } from "@/shared/auth/guards";
import { db } from "@/shared/db/client";
import { GroupControls, NewGroupForm, RemoveMemberButton } from "@/features/institution/comm-forms";
import { groupMemberIds, listGroups } from "@/shared/institution/groups";
import { studentsInInstitution } from "@/shared/institution/institutions";
import { listStaff } from "@/shared/institution/staff";
import { agreementOn } from "@/shared/institution/console-data";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";

export const metadata: Metadata = { title: "Groups" };

export default function Page() {
  return (
    <Suspense fallback={<Loading label="groups" />}>
      <Groups />
    </Suspense>
  );
}

async function Groups() {
  const me = await requireAdministrator();
  const id = me.institution.id;
  const advisors = listStaff(db, id)
    .filter((s) => s.status === "active" && s.advises)
    .map((s) => ({ id: s.accountId, label: s.email }));
  const show = agreementOn(db, id);
  const students = show ? studentsInInstitution(db, id) : [];
  const names = new Map(students.map((s) => [s.id, s.name]));
  const options = students.map((s) => ({ id: s.id, label: s.name }));
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Groups label students (Posse, student-athletes, exchange). Staff can filter by them and write to a whole group.
        The students see their own labels.
      </p>
      <NewGroupForm advisors={advisors} />
      {listGroups(db, id).map((g) => (
        <Card key={g.id} size="sm">
          <CardHeader>
            <CardTitle>
              {g.name} <span className="text-xs font-normal text-muted-foreground">{g.members} students</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <GroupControls groupId={g.id} liaison={g.liaisonAccountId ?? ""} advisors={advisors} students={options} />
            {show && (
              <ul className="flex flex-wrap gap-2 text-xs">
                {groupMemberIds(db, g.id).map((sid) => (
                  <li key={sid} className="rounded bg-muted px-2 py-0.5">
                    {names.get(sid) ?? "student"} <RemoveMemberButton groupId={g.id} studentId={sid} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
