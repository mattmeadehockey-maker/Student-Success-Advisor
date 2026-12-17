import { ActivityCard } from "@/features/institution/activity-card";
import { Button } from "@/shared/ui/button";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireInstitutionAdmin } from "@/shared/auth/institution-admin";
import { db } from "@/shared/db/client";
import { AdvisorViewForm, CapacityForm } from "@/features/admin/institution-forms";
import { capacityOf, setupSteps } from "@/shared/institution/capacity";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";

type Props = { params: Promise<{ id: string }> };

export default function OverviewPage({ params }: Props) {
  return (
    <Suspense fallback={<Loading label="the overview" />}>
      <Overview params={params} />
    </Suspense>
  );
}

async function Overview({ params }: Props) {
  const { institution: s } = await requireInstitutionAdmin((await params).id);
  const cap = capacityOf(db, s.id);
  const steps = setupSteps(db, s.id);
  const doneCount = steps.filter((st) => st.done).length;
  return (
    <div className="space-y-4">
      <Card size="sm">
        <CardHeader>
          <CardTitle>Support</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-sm">
          <form action="/support" method="post">
            <input type="hidden" name="institution" value={s.id} />
            <Button type="submit" size="sm" variant="outline">
              View as Administrator (read only)
            </Button>
          </form>
          <p className="text-xs text-muted-foreground">
            Opens this institution&apos;s Administrator pages. You can&apos;t change anything. Every page you open is
            written to the record below, which its Administrators can read.
          </p>
        </CardContent>
      </Card>
      <ActivityCard institutionId={s.id} />
      <Card size="sm">
        <CardHeader>
          <CardTitle>
            Setup checklist ({doneCount} of {steps.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-0.5 text-sm">
            {steps.map((st) => (
              <li key={st.id} className={st.done ? "text-foreground" : "text-muted-foreground"}>
                {st.done ? "✓" : "○"} {st.label}
                {st.optional && !st.done ? " (optional)" : ""}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Join link</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-sm">
          <p>
            <code className="select-all">{`${(process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "")}/join/${s.id}`}</code>
          </p>
          <p className="text-xs text-muted-foreground">
            Send this to the institution&apos;s students. They sign in with their school account, or enter an invite
            code from the Students tab.
          </p>
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Seats</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p className="text-muted-foreground">
            {cap.used} used{cap.limit !== null ? ` of ${cap.limit}` : ", no limit set"}
            {cap.full ? ". Full: new sign-ups with this institution's codes are refused." : ""}
            {!cap.full && cap.nearLimit ? ". Nearly full." : ""}
          </p>
          <CapacityForm institutionId={s.id} seatLimit={s.seatLimit} emailDomains={s.emailDomains} />
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Advisor view</CardTitle>
        </CardHeader>
        <CardContent>
          <AdvisorViewForm institutionId={s.id} on={s.advisorViewEnabled} />
        </CardContent>
      </Card>
    </div>
  );
}
