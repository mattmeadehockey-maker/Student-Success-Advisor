import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireAdmin } from "@/shared/auth/admin";
import { db } from "@/shared/db/client";
import { listDaily, rollUp, scoreboard } from "@/shared/health/daily";
import { FunnelCard } from "@/features/admin/funnel-card";
import { ScoreboardCharts } from "@/features/admin/scoreboard-charts";
import { activationFunnel } from "@/shared/usage/funnel";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export default function ScoreboardPage() {
  return (
    <Suspense fallback={<Loading label="the scoreboard" />}>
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
  const change = s.signups7 - s.signupsPrev7;
  return (
    <div className="space-y-4">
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
              note={`Last 7 days${s.aiFailureRate7 === null ? "" : `; ${s.aiFailureRate7}% of AI calls failed`}. Details are in Site health above.`}
            />
          </div>
        </CardContent>
      </Card>
      <FunnelCard funnel={funnel} />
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
