import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { requireAdministrator } from "@/shared/auth/guards";
import { db } from "@/shared/db/client";
import { RequestSeatsButton } from "@/features/institution/console-forms";
import { estimatedCost, usageByMonth } from "@/shared/institution/ai-usage";
import { capacityOf } from "@/shared/institution/capacity";
import { checklist, recentEvents } from "@/shared/institution/console-data";
import { connectionInfo } from "@/shared/institution/connections";
import { listStaff } from "@/shared/institution/staff";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export const metadata: Metadata = { title: "Institution" };

export default function InstitutionPage() {
  return (
    <Suspense fallback={<Loading label="your institution" />}>
      <Overview />
    </Suspense>
  );
}

const fmt = (d: Date | null) =>
  d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "not set";

async function Overview() {
  const me = await requireAdministrator();
  const id = me.institution.id;
  const seats = capacityOf(db, id);
  const staff = listStaff(db, id);
  const advisors = staff.filter((s) => s.role === "advisor" && s.status === "active").length;
  const waiting = staff.filter((s) => s.status === "pending").length;
  const steps = checklist(db, id);
  const aiState = connectionInfo(db, id, "gemini");
  const month = usageByMonth(db, id, 1).at(-1)!;
  const pct = seats.limit ? Math.min(100, Math.round((seats.used / seats.limit) * 100)) : 0;
  return (
    <>
      <PageHeader title={me.institution.name} tip="Your institution at a glance." />
      <div className="grid gap-4 sm:grid-cols-3">
        <Card size="sm">
          <CardHeader>
            <CardDescription className="text-xs">Seats used</CardDescription>
            <CardTitle className="text-2xl">
              {seats.limit === null ? seats.used : `${seats.used} of ${seats.limit}`}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {seats.limit !== null && (
              <div className="h-2 overflow-hidden rounded bg-muted" role="img" aria-label={`${pct}% of seats used`}>
                <div
                  className={seats.full ? "h-full bg-destructive" : "h-full bg-primary"}
                  style={{ width: `${pct}%` }}
                />
              </div>
            )}
            {seats.nearLimit && <RequestSeatsButton />}
          </CardContent>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardDescription className="text-xs">Advisors</CardDescription>
            <CardTitle className="text-2xl">{advisors}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {waiting ? `${waiting} waiting for approval` : "None waiting"}
          </CardContent>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardDescription className="text-xs">License</CardDescription>
            <CardTitle className="text-2xl capitalize">{me.institution.status}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">Renews {fmt(me.institution.renewsAt)}</CardContent>
        </Card>
      </div>
      <Card size="sm" className="mt-4">
        <CardHeader>
          <CardTitle>Set up</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-1 text-sm">
            {steps.map((s) => (
              <li
                key={s.label}
                className={!s.done && s.id === "gemini" && aiState?.status === "failed" ? "text-destructive" : ""}
              >
                {s.done ? "✓" : "○"} {s.label}
                {s.optional ? " (optional)" : ""}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
      <Card size="sm" className="mt-4">
        <CardHeader>
          <CardTitle>AI this month</CardTitle>
          <CardDescription className="text-xs">
            {month.requests} requests from {month.students} students. Estimated cost about $
            {estimatedCost(month.requests)} (an estimate; your Google account has the real bill).
          </CardDescription>
        </CardHeader>
      </Card>
      <Card size="sm" className="mt-4">
        <CardHeader>
          <CardTitle>Recent activity</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-1 text-xs text-muted-foreground">
            {recentEvents(db, me.institution.name).map((e, i) => (
              <li key={i}>
                {fmt(e.at)}: {e.action}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </>
  );
}
