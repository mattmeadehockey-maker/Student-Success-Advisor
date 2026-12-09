import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireAdmin } from "@/shared/auth/admin";
import { COST_LABELS, dollars, monthlyCosts } from "@/shared/costs/costs";
import { db } from "@/shared/db/client";
import { listDaily } from "@/shared/health/daily";
import { AddCostForm, RemoveCostButton } from "@/features/admin/admin-forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export default function AdminCostsPage() {
  return (
    <Suspense fallback={<Loading label="costs" />}>
      <Costs />
    </Suspense>
  );
}

async function Costs() {
  await requireAdmin();
  const months = monthlyCosts(db);
  const students = new Map(listDaily(db, 400).map((d) => [d.day.slice(0, 7), d.accounts]));
  const thisMonth = new Date().toISOString().slice(0, 7);
  return (
    <div className="space-y-4">
      <Card size="sm">
        <CardHeader>
          <CardTitle>What the site costs</CardTitle>
          <CardDescription className="text-xs">
            Type in each bill (Fly, Resend, the domain) as it arrives. Students pay for their own Gemini AI use with
            their own free keys, so that isn&apos;t in here.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AddCostForm labels={COST_LABELS} month={thisMonth} />
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>By month</CardTitle>
        </CardHeader>
        <CardContent>
          {months.length === 0 ? (
            <p className="text-sm text-muted-foreground">No bills entered yet.</p>
          ) : (
            <ul className="space-y-4">
              {months.map((m) => {
                const n = students.get(m.month);
                return (
                  <li key={m.month}>
                    <p className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                      <span className="font-medium">{m.month}</span>
                      <span className="tabular-nums">
                        <b>{dollars(m.totalCents)}</b>
                        {n
                          ? ` · ${dollars(Math.round(m.totalCents / n))} per student (${n} at month end)`
                          : ""}
                      </span>
                    </p>
                    <ul className="mt-1 divide-y text-sm">
                      {m.entries.map((e) => (
                        <li key={e.id} className="flex items-center justify-between gap-3 py-1">
                          <span>{e.label}</span>
                          <span className="flex items-center gap-2 tabular-nums">
                            {dollars(e.cents)}
                            <RemoveCostButton id={e.id} />
                          </span>
                        </li>
                      ))}
                    </ul>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
