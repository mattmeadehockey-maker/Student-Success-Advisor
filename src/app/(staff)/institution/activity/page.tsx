import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { requireAdministrator } from "@/shared/auth/guards";
import { db } from "@/shared/db/client";
import { activityFor } from "@/shared/institution/activity";
import { ActivityList } from "@/features/institution/activity-list";
import { Card, CardContent } from "@/shared/ui/card";

export const metadata: Metadata = { title: "Advisor activity" };

export default function ActivityPage() {
  return (
    <Suspense fallback={<Loading label="the activity record" />}>
      <All />
    </Suspense>
  );
}

/** Everything advisors and Administrators did in the app. Only the institution's primary Administrator may read it. */
async function All() {
  const me = await requireAdministrator();
  if (!me.staff.isPrimary && !me.support) {
    return (
      <>
        <PageHeader title="Advisor activity" />
        <p className="text-sm text-muted-foreground">
          Only your institution&apos;s primary Administrator can read this.
        </p>
      </>
    );
  }
  const rows = activityFor(db, me.institution.id);
  return (
    <>
      <PageHeader
        title="Advisor activity"
        tip="Questions asked of the AI about students, tasks given, messages sent and staff approved, newest first. Students can't see this. It is deleted when your license ends, after 30 days."
      />
      <Card>
        <CardContent>
          <ActivityList rows={rows} showWho />
        </CardContent>
      </Card>
    </>
  );
}
