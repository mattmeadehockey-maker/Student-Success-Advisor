import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireInstitutionAdmin } from "@/shared/auth/institution-admin";
import { db } from "@/shared/db/client";
import { InstitutionInviteForm } from "@/features/admin/institution-forms";
import { studentsInInstitution } from "@/shared/institution/institutions";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

type Props = { params: Promise<{ id: string }> };

export default function StudentsPage({ params }: Props) {
  return (
    <Suspense fallback={<Loading label="the students" />}>
      <Students params={params} />
    </Suspense>
  );
}

async function Students({ params }: Props) {
  const { institution: s } = await requireInstitutionAdmin((await params).id);
  const students = studentsInInstitution(db, s.id);
  return (
    <div className="space-y-4">
      <Card size="sm">
        <CardHeader>
          <CardTitle>Student invite codes</CardTitle>
          <CardDescription className="text-xs">
            A student who signs up with one of these codes joins this institution and counts against its seats.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <InstitutionInviteForm institutionId={s.id} />
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Students ({students.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {students.length === 0 ? (
            <p className="text-sm text-muted-foreground">None yet.</p>
          ) : (
            <ul className="columns-1 gap-6 text-sm sm:columns-2">
              {students.map((st) => (
                <li key={st.id} className="py-0.5">
                  {st.name}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
