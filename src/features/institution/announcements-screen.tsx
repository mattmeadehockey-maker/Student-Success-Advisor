import { db } from "@/shared/db/client";
import type { StaffContext } from "@/shared/auth/guards";
import { sentBy } from "@/shared/institution/announcements";
import { assignedStudentIds } from "@/shared/institution/assignments";
import { listGroups } from "@/shared/institution/groups";
import { studentsInInstitution } from "@/shared/institution/institutions";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Composer, RetractButton, type AudienceChoice } from "./comm-forms";

/** The composer and the list of what was sent, for an advisor (their own students) or an Administrator (everyone). */
export function AnnouncementsScreen({ me }: { me: StaffContext }) {
  const admin = me.staff.role === "administrator";
  const everyone = studentsInInstitution(db, me.institution.id);
  const mineIds = new Set(assignedStudentIds(db, me.accountId));
  const mine = everyone.filter((s) => mineIds.has(s.id));
  const groups = listGroups(db, me.institution.id).filter(
    (g) => admin || g.liaisonAccountId === me.accountId || mine.length > 0,
  );
  const audiences: AudienceChoice[] = [];
  if (me.staff.advises) {
    audiences.push({ value: "my_students", label: `All my students (${mine.length})` });
    if (groups.length) audiences.push({ value: "my_students_in_group", label: "My students in a group" });
    if (mine.length) audiences.push({ value: "one_student", label: "One student" });
  }
  if (admin) {
    audiences.push({ value: "institution", label: `Everyone at ${me.institution.name} (${everyone.length})` });
    if (groups.length) audiences.push({ value: "institution_group", label: "A whole group" });
  } else if (groups.some((g) => g.liaisonAccountId === me.accountId)) {
    audiences.push({ value: "institution_group", label: "A whole group I'm the liaison for" });
  }
  const groupOptions = groups.map((g) => ({ id: g.id, label: `${g.name} (${g.members})` }));
  const studentOptions = (admin && !me.staff.advises ? everyone : mine).map((s) => ({ id: s.id, label: s.name }));
  const sent = sentBy(db, me.institution.id, me.accountId, admin);
  return (
    <div className="space-y-4">
      <Card size="sm">
        <CardHeader>
          <CardTitle>New announcement</CardTitle>
          <CardDescription className="text-xs">Who gets it is fixed the moment you send it.</CardDescription>
        </CardHeader>
        <CardContent>
          {audiences.length === 0 ? (
            <p className="text-sm text-muted-foreground">You have no students to write to yet.</p>
          ) : (
            <Composer audiences={audiences} groups={groupOptions} students={studentOptions} />
          )}
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Sent</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {sent.length === 0 && <p className="text-muted-foreground">Nothing sent yet.</p>}
          {sent.map((a) => (
            <div key={a.id} className="border-b pb-2 last:border-0">
              {a.title && <p className="font-medium">{a.title}</p>}
              <p className="whitespace-pre-line">{a.body}</p>
              <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                {a.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })} · reached {a.recipients}
                {a.retractedAt ? " · retracted" : <RetractButton id={a.id} />}
              </p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
