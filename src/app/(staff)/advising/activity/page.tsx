import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { requireAdvisorRole } from "@/shared/auth/guards";
import { db } from "@/shared/db/client";
import { activityFor } from "@/shared/institution/activity";
import { ActivityList } from "@/features/institution/activity-list";
import { Card, CardContent } from "@/shared/ui/card";

export const metadata: Metadata = { title: "My activity" };

export default function MyActivityPage() {
  return (
    <Suspense fallback={<Loading label="your activity" />}>
      <Mine />
    </Suspense>
  );
}

/** An advisor's own record: what they asked the AI, tasks they gave and messages they sent. Students never see it. */
async function Mine() {
  const me = await requireAdvisorRole();
  const rows = activityFor(db, me.institution.id, { accountId: me.accountId });
  return (
    <>
      <PageHeader
        title="My activity"
        tip="What you asked the AI about students, tasks you gave and messages you sent. Your institution's primary Administrator can read this too. Students can't."
      />
      <Card>
        <CardContent>
          <ActivityList rows={rows} showWho={false} />
        </CardContent>
      </Card>
    </>
  );
}
