import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireAdmin } from "@/shared/auth/admin";
import { db } from "@/shared/db/client";
import { listDaily, rollUp, scoreboard } from "@/shared/health/daily";
import { AttentionCard } from "@/features/admin/attention-card";
import { FunnelCard } from "@/features/admin/funnel-card";
import { ScoreboardCharts } from "@/features/admin/scoreboard-charts";
import { activationFunnel } from "@/shared/usage/funnel";
import { RetentionCard } from "@/features/admin/retention-card";
import { retentionByWeek } from "@/shared/usage/retention";
import { signUpSources } from "@/shared/usage/sign-up-sources";
import { VisitsCard } from "@/features/admin/visits-card";
import { visitSummary } from "@/shared/usage/visits";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export default function ScoreboardPage() {
  return (
    <Suspense fallback={<Loading label="the dashboard" />}>
      <Scoreboard />
    </Suspense>
  );
}

function Answer({ question, big, note }: { question: string; big: string; note: string }) {
  return (
    <div className="rounded-md border p-3">
      <h3 className="text-xs text-muted-foreground">{question}</h3>
      <p className="mt-0.5 text-2xl font-semibold tabular-nums">{big}</p>
      <p className="mt-1 text-xs text-muted-foreground">{note}</p>
    </div>
  );
}

async function Scoreboard() {
  await requireAdmin();
  rollUp(db);
  const s = scoreboard(db);
  const points = listDaily(db, 60);
  const funnel = activationFunnel(db);
  const sources = signUpSources(db);
  const visits = visitSummary(db);
  const retention = retentionByWeek(db);
  const change = s.signups7 - s.signupsPrev7;
  return (
    <div className="space-y-4">
      <AttentionCard />
      <Card size="sm">
        <CardHeader>
          <CardTitle>The four questions</CardTitle>
          <CardDescription className="text-xs">
            Day-level counts only, kept 13 months. Nobody is named and nothing they wrote is stored here.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Answer
              question="Are we growing?"
              big={`${s.signups7} new`}
              note={`Last 7 days (${change === 0 ? "same as" : `${change > 0 ? "+" : ""}${change} vs`} the week before). ${s.accounts} ${s.accounts === 1 ? "student" : "students"} in total.`}
            />
            <Answer
              question="Do they stick?"
              big={s.stillActive === null ? "Too early" : `${s.stillActive}%`}
              note={
                s.stillActive === null
                  ? "Shows once someone has had an account for two weeks."
                  : "Of students who joined over two weeks ago, the share who used the site in the last 7 days."
              }
            />
            <Answer
              question="Are they using it?"
              big={`${s.active7} ${s.active7 === 1 ? "student" : "students"}`}
              note="Used a counted feature in the last 7 days."
            />
            <Answer
              question="Is anything broken?"
              big={`${s.errors7} errors`}
              note={`Last 7 days${s.aiFailureRate7 === null ? "" : `; ${s.aiFailureRate7}% of AI calls failed`}. Details are under Platform, Site.`}
            />
          </div>
        </CardContent>
      </Card>
      <FunnelCard funnel={funnel} />
      <RetentionCard retention={retention} />
      <VisitsCard visits={visits} />
      <Card size="sm">
        <CardHeader>
          <CardTitle>Where sign-ups came from</CardTitle>
          <CardDescription className="text-xs">
            Add <code>?ref=orientation</code> (any short word: letters, digits, - and _) to a link, for example{" "}
            <code>/welcome?ref=finclub</code>, and sign-ups through it are counted here. Counts only.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {sources.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No sign-up has come through a code yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th scope="col" className="pb-1 font-normal">
                    Code
                  </th>
                  <th scope="col" className="pb-1 text-right font-normal">
                    7 days
                  </th>
                  <th scope="col" className="pb-1 text-right font-normal">
                    30 days
                  </th>
                  <th scope="col" className="pb-1 text-right font-normal">
                    All time
                  </th>
                </tr>
              </thead>
              <tbody>
                {sources.rows.map((r) => (
                  <tr key={r.ref} className="border-t">
                    <th scope="row" className="py-1 text-left font-medium">
                      {r.ref}
                    </th>
                    <td className="py-1 text-right tabular-nums">{r.last7}</td>
                    <td className="py-1 text-right tabular-nums">{r.last30}</td>
                    <td className="py-1 text-right tabular-nums">{r.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            {sources.withoutCode} {sources.withoutCode === 1 ? "account" : "accounts"} came without a code.
          </p>
        </CardContent>
      </Card>
      {points.length >= 2 ? (
        <ScoreboardCharts
          points={points.map((p) => ({ day: p.day, accounts: p.accounts, signups: p.signups, active: p.active }))}
        />
      ) : (
        <p className="text-sm text-muted-foreground">Charts appear after the first couple of days.</p>
      )}
    </div>
  );
}
