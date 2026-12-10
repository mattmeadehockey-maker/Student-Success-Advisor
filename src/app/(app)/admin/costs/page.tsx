import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireAdmin } from "@/shared/auth/admin";
import { COST_LABELS, dollars, monthlyCosts } from "@/shared/costs/costs";
import { db } from "@/shared/db/client";
import { listDaily } from "@/shared/health/daily";
import { AddCostForm, AiPricesForm, RemoveCostButton } from "@/features/admin/admin-forms";
import { HOSTED_MONTHLY_CAP_DEFAULT } from "@/shared/gemini/hosted";
import { aiPrices, hostedStats } from "@/shared/gemini/hosted-stats";
import { serverEnv } from "@/shared/lib/env";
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
  const prices = aiPrices(db);
  const ai = hostedStats(db, prices);
  const env = serverEnv();
  const cap = env.hostedMonthlyCap ?? HOSTED_MONTHLY_CAP_DEFAULT;
  const share = Math.min(100, Math.round((ai.used / cap) * 100));
  const peak = Math.max(1, ...ai.daily.map((d) => d.chat + d.docs));
  return (
    <div className="space-y-4">
      <Card size="sm">
        <CardHeader>
          <CardTitle>Included AI, {ai.month}</CardTitle>
          <CardDescription className="text-xs">
            {env.hostedGeminiApiKey
              ? "Accounts without their own Gemini key use the site's key, within a daily and weekly allowance each and this monthly cap."
              : "Not switched on: set HOSTED_GEMINI_API_KEY on the server to give accounts the included AI."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div>
            <p className="flex flex-wrap items-baseline justify-between gap-2">
              <span>
                <b className="tabular-nums">{ai.used.toLocaleString()}</b> of {cap.toLocaleString()} uses ({ai.chat}{" "}
                chat, {ai.docs} readings)
              </span>
              <span className="tabular-nums">About {dollars(Math.round(ai.estimatedDollars * 100))} so far</span>
            </p>
            <div
              role="progressbar"
              aria-label="Included AI used this month"
              aria-valuenow={share}
              aria-valuemin={0}
              aria-valuemax={100}
              className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted"
            >
              <div
                className={share >= 90 ? "h-full bg-destructive" : "h-full bg-primary"}
                style={{ width: `${share}%` }}
              />
            </div>
          </div>
          <AiPricesForm chat={prices.chat} doc={prices.doc} />
          <div>
            <h3 className="label-caps mb-1">Last 30 days</h3>
            <div className="flex h-16 items-end gap-0.5" role="img" aria-label="Included AI uses per day, last 30 days">
              {ai.daily.map((d) => (
                <div
                  key={d.day}
                  title={`${d.day}: ${d.chat + d.docs}`}
                  className="flex-1 rounded-t-sm bg-primary/70"
                  style={{ height: `${Math.max(2, ((d.chat + d.docs) / peak) * 100)}%` }}
                />
              ))}
            </div>
          </div>
          <div>
            <h3 className="label-caps mb-1">Heaviest accounts this month</h3>
            {ai.top.length === 0 ? (
              <p className="text-muted-foreground">Nobody has used it yet.</p>
            ) : (
              <ul className="divide-y">
                {ai.top.map((t) => (
                  <li key={t.name} className="flex items-center justify-between gap-3 py-1">
                    <span>{t.name}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {t.chat} chat · {t.docs} readings
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>What the site costs</CardTitle>
          <CardDescription className="text-xs">
            Type in each bill (Fly, Resend, the domain) as it arrives. The included AI is shown in the card above;
            students who add their own key pay nothing here.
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
                        {n ? ` · ${dollars(Math.round(m.totalCents / n))} per student (${n} at month end)` : ""}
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
