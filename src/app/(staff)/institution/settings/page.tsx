import { ActivityCard } from "@/features/institution/activity-card";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireAdministrator } from "@/shared/auth/guards";
import { db } from "@/shared/db/client";
import {
  AiSettingsForm,
  RemoveKeyButton,
  StudentInviteForm,
  TestKeyButton,
} from "@/features/institution/console-forms";
import { estimatedCost, usageByMonth } from "@/shared/institution/ai-usage";
import { connectionInfo } from "@/shared/institution/connections";
import { INSTITUTION_AI_DEFAULT_MONTHLY_CAP } from "@/shared/institution/institution-ai";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export const metadata: Metadata = { title: "Institution settings" };

export default function SettingsPage() {
  return (
    <Suspense fallback={<Loading label="your settings" />}>
      <Settings />
    </Suspense>
  );
}

async function Settings() {
  const me = await requireAdministrator();
  const id = me.institution.id;
  const key = connectionInfo(db, id, "gemini");
  const usage = usageByMonth(db, id, 6);
  const cap = me.institution.aiMonthlyCapPerStudent ?? INSTITUTION_AI_DEFAULT_MONTHLY_CAP;
  const status = !key?.secretSet
    ? "not added"
    : key.status === "failed"
      ? "stopped working"
      : key.status === "ok"
        ? "connected"
        : "added, not yet checked";
  return (
    <div className="space-y-4">
      <Card size="sm">
        <CardHeader>
          <CardTitle>AI key</CardTitle>
          <CardDescription className="text-xs">
            Your students&apos; Advisor runs on your key, and your institution pays for it. Nobody can read the key back
            after you save it. Gemini key: {status}
            {key?.lastCheckedAt ? ` · checked ${key.lastCheckedAt.toLocaleString("en-US")}` : ""}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <AiSettingsForm cap={cap} keySet={!!key?.secretSet} />
          {key?.secretSet && (
            <div className="flex flex-wrap gap-2">
              <TestKeyButton />
              <RemoveKeyButton />
            </div>
          )}
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>AI use, last 6 months</CardTitle>
          <CardDescription className="text-xs">
            Costs are estimates; your Google account has the real bill.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th>Month</th>
                <th>Requests</th>
                <th>Students</th>
                <th>Estimated cost</th>
              </tr>
            </thead>
            <tbody>
              {usage.map((u) => (
                <tr key={u.month}>
                  <td>{u.month}</td>
                  <td>{u.requests}</td>
                  <td>{u.students}</td>
                  <td>${estimatedCost(u.requests)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Joining</CardTitle>
          <CardDescription className="text-xs">
            Students: /join/{id}. Advisors: /join/{id}/advisor. Or make a one-use student code below.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <StudentInviteForm />
        </CardContent>
      </Card>
      <ActivityCard institutionId={id} />
    </div>
  );
}
