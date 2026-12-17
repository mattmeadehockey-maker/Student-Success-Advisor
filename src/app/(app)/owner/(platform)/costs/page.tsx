import { Suspense } from "react";
import { siteKey } from "@/shared/gemini/config";
import { Loading } from "@/shared/app-shell/no-data";
import { requireOwner } from "@/shared/auth/admin";
import { COST_LABELS, dollars, monthlyCosts } from "@/shared/costs/costs";
import { db } from "@/shared/db/client";
import { listDaily } from "@/shared/health/daily";
import { AddCostForm, AiPricesForm, RemoveCostButton } from "@/features/admin/admin-forms";
import { HOSTED_MONTHLY_CAP_DEFAULT } from "@/shared/gemini/hosted";
import { aiPrices, hostedStats } from "@/shared/gemini/hosted-stats";
import { aiCostSummary, type AiCostSummary } from "@/shared/gemini/cost";
import { AI_FEATURE_LABELS } from "@/shared/gemini/usage-scope";
import { accounts } from "@/shared/db/schema";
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
  await requireOwner();
  const months = monthlyCosts(db);
  const students = new Map(listDaily(db, 400).map((d) => [d.day.slice(0, 7), d.accounts]));
  const thisMonth = new Date().toISOString().slice(0, 7);
  const prices = aiPrices(db);
  const ai = hostedStats(db, prices);
  const env = serverEnv();
  const cap = env.hostedMonthlyCap ?? HOSTED_MONTHLY_CAP_DEFAULT;
  const share = Math.min(100, Math.round((ai.used / cap) * 100));
  const peak = Math.max(1, ...ai.daily.map((d) => d.chat + d.docs));
  const measured = aiCostSummary(db);
  const names = new Map(
    db
      .select()
      .from(accounts)
      .all()
      .flatMap((a) => (a.studentId ? [[a.studentId, a.username] as [string, string]] : [])),
  );
  return (
    <div className="space-y-4">
      <MeasuredAiCost cost={measured} names={names} />
      <Card size="sm">
        <CardHeader>
          <CardTitle>Included AI, {ai.month}</CardTitle>
          <CardDescription className="text-xs">
            {siteKey()
              ? "Accounts without their own Gemini key use the site's key, within a daily and weekly allowance each and this monthly cap."
              : "Not switched on: on Owner → Platform, use your Gemini key for the whole site (or set HOSTED_GEMINI_API_KEY on the server)."}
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

/** Small amounts need more than cents: $0.0042 a question is the number that matters. */
function usd(n: number): string {
  if (n === 0) return "$0";
  if (n < 0.01) return `$${n.toFixed(4)}`;
  if (n < 1) return `$${n.toFixed(3)}`;
  return `$${n.toFixed(2)}`;
}

/** What Gemini actually cost, from the tokens Google reported on each call (see src/shared/gemini/cost.ts). */
function MeasuredAiCost({ cost, names }: { cost: AiCostSummary; names: Map<string, string> }) {
  const peak = Math.max(...cost.daily.map((d) => d.usd), 0.000001);
  const unpriced = cost.byModel.filter((m) => !m.priced);
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Measured AI cost, last {cost.days} days</CardTitle>
        <CardDescription className="text-xs">
          From the tokens Google reports on every Gemini call (every key, the site&apos;s and students&apos; own),
          priced with the table in src/shared/gemini/pricing.ts. Use it to set the Premium price.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {cost.calls === 0 ? (
          <p className="text-muted-foreground">
            No calls measured yet. Ask the Advisor something to see the first ones.
          </p>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["Spent", usd(cost.totalUsd)],
                ["At this rate, a month", usd(cost.projectedMonthUsd)],
                ["Per Advisor question", cost.usdPerQuestion === null ? "–" : usd(cost.usdPerQuestion)],
                [`Per active student (${cost.activeStudents})`, usd(cost.usdPerActiveStudent)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="text-base font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <div>
              <h3 className="label-caps mb-1">Per day</h3>
              <div className="flex h-16 items-end gap-0.5" role="img" aria-label="Measured AI cost per day">
                {cost.daily.map((d) => (
                  <div
                    key={d.day}
                    title={`${d.day}: ${usd(d.usd)}`}
                    className="flex-1 rounded-t-sm bg-primary/70"
                    style={{ height: `${Math.max(2, (d.usd / peak) * 100)}%` }}
                  />
                ))}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <h3 className="label-caps mb-1">By feature</h3>
                <ul className="divide-y">
                  {cost.byFeature.map((f) => (
                    <li key={f.feature} className="flex items-center justify-between gap-3 py-1">
                      <span>{AI_FEATURE_LABELS[f.feature]}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {usd(f.usd)} · {f.calls.toLocaleString()} calls
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="label-caps mb-1">By model</h3>
                <ul className="divide-y">
                  {cost.byModel.map((m) => (
                    <li key={m.model} className="flex items-center justify-between gap-3 py-1">
                      <span className="min-w-0 truncate font-mono text-xs">{m.model}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {usd(m.usd)} · {m.calls.toLocaleString()} calls
                      </span>
                    </li>
                  ))}
                </ul>
                {unpriced.length > 0 && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    No price on file for {unpriced.map((m) => m.model).join(", ")}; counted at the dearest Flash price.
                  </p>
                )}
              </div>
            </div>
            <div>
              <h3 className="label-caps mb-1">Dearest students</h3>
              <ul className="divide-y">
                {cost.topStudents.map((t) => (
                  <li key={t.studentId} className="flex items-center justify-between gap-3 py-1">
                    <span>{names.get(t.studentId) ?? "(no account)"}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {usd(t.usd)} · {t.calls.toLocaleString()} calls
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
