import type { Retention } from "@/shared/usage/retention";
import { MIN_COHORT, RETENTION_WEEKS } from "@/shared/usage/retention";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

const day = (ymd: string) =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(
    new Date(`${ymd}T12:00:00Z`),
  );

/** Do they come back: each row is a sign-up week, each column a week after it, each cell the share who used the site. */
export function RetentionCard({ retention }: { retention: Retention }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Do they come back?</CardTitle>
        <CardDescription className="text-xs">
          Rows are the week students signed up; columns are weeks since (0 is the sign-up week). Each cell is the share
          of that week&apos;s sign-ups who used a counted feature that week. Percentages stay hidden for weeks with
          fewer than {MIN_COHORT} sign-ups, so one person can&apos;t look like 0% or 100%. Admins are left out.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {retention.rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No sign-ups yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem] text-sm">
              <thead>
                <tr className="text-xs text-muted-foreground">
                  <th scope="col" className="pb-1 text-left font-normal">
                    Signed up
                  </th>
                  <th scope="col" className="pb-1 text-right font-normal">
                    Students
                  </th>
                  {Array.from({ length: RETENTION_WEEKS + 1 }, (_, k) => (
                    <th key={k} scope="col" className="pb-1 text-right font-normal">
                      W{k}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {retention.rows.map((r) => (
                  <tr key={r.week} className="border-t">
                    <th scope="row" className="py-1 text-left font-normal">
                      Week of {day(r.week)}
                    </th>
                    <td className="py-1 text-right tabular-nums">{r.size}</td>
                    {r.cells.map((c, k) => (
                      <td key={k} className="py-1 text-right tabular-nums text-muted-foreground">
                        {c === null ? "" : <span className="text-foreground">{c}%</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {retention.hiddenSmall > 0 && (
          <p className="mt-2 text-xs text-muted-foreground">
            {retention.hiddenSmall} {retention.hiddenSmall === 1 ? "week has" : "weeks have"} too few sign-ups to show
            percentages yet.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
