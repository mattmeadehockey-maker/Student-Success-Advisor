import type { ActivationFunnel, FunnelCohort } from "@/shared/usage/funnel";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

function Cohort({ title, cohort }: { title: string; cohort: FunnelCohort }) {
  const total = cohort.rows[0]?.count ?? 0;
  return (
    <div>
      <h3 className="mb-2 text-sm font-medium">
        {title} <span className="font-normal text-muted-foreground">· {total} signed up</span>
      </h3>
      {total === 0 ? (
        <p className="text-xs text-muted-foreground">No sign-ups in this period yet.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th scope="col" className="pb-1 font-normal">
                Step
              </th>
              <th scope="col" className="pb-1 text-right font-normal">
                Students
              </th>
              <th scope="col" className="w-1/3 pb-1 pl-3 font-normal">
                Share of sign-ups
              </th>
              <th scope="col" className="pb-1 text-right font-normal">
                Not yet
              </th>
            </tr>
          </thead>
          <tbody>
            {cohort.rows.map((row) => (
              <tr key={row.key} className="border-t">
                <th scope="row" className="py-1.5 pr-2 text-left font-normal">
                  {row.label}
                </th>
                <td className="py-1.5 text-right tabular-nums">{row.count}</td>
                <td className="py-1.5 pl-3">
                  <div className="flex items-center gap-2">
                    <div className="h-2 flex-1 rounded-full bg-muted" aria-hidden>
                      <div className="h-2 rounded-full bg-primary" style={{ width: `${row.percent ?? 0}%` }} />
                    </div>
                    <span className="w-9 text-right text-xs tabular-nums text-muted-foreground">
                      {row.percent === null ? "" : `${row.percent}%`}
                    </span>
                  </div>
                </td>
                <td className="py-1.5 text-right tabular-nums text-muted-foreground">{row.notYet ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {total > 0 && (
        <p className="mt-1 text-xs text-muted-foreground">
          Only {cohort.oldEnough} of {total} joined a week ago or more, so only they could have come back.
        </p>
      )}
    </div>
  );
}

/** Where new students get through the early steps and where they stop. Counts only; admins and demos are left out. */
export function FunnelCard({ funnel }: { funnel: ActivationFunnel }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Where new students stall</CardTitle>
        <CardDescription className="text-xs">
          Steps can happen in any order, so each row counts the students who did that thing. &ldquo;Not yet&rdquo; is
          how many students who confirmed their email have not done it (for the email row, how many never confirmed).
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-2">
        <Cohort title="Last 30 days" cohort={funnel.last30} />
        <Cohort title="All time" cohort={funnel.allTime} />
      </CardContent>
    </Card>
  );
}
