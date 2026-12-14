import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireSchoolAdmin } from "@/shared/auth/school-admin";
import { db } from "@/shared/db/client";
import { AddAdvisorForm, RemoveAdvisorButton } from "@/features/admin/school-forms";
import { listAdvisors } from "@/shared/school/advisor";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

type Props = { params: Promise<{ id: string }> };

export default function AdvisorsPage({ params }: Props) {
  return (
    <Suspense fallback={<Loading label="the advisors" />}>
      <Advisors params={params} />
    </Suspense>
  );
}

async function Advisors({ params }: Props) {
  const { school: s } = await requireSchoolAdmin((await params).id);
  const advisors = listAdvisors(db, s.id);
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Advisors ({advisors.length})</CardTitle>
        <CardDescription className="text-xs">
          Advisors see summaries and alerts for this school&apos;s students only, never chats, and only once the advisor
          view is on.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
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
      </CardContent>
    </Card>
  );
}
