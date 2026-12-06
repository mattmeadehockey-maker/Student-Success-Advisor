import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import type { SubmissionTiming } from "@/features/insights/lib/canvas-data";
import type { WeekdayScores } from "@/features/insights/lib/weekday";
import { cn } from "@/shared/lib/utils";
import { pct } from "./driver-parts";
import { StatBox } from "@/shared/components/stat-box";
import { CONFIDENCE_THRESHOLDS, DRIVER_MIN_GROUP } from "@/shared/config";

/** Section 3: your average by how early the work was handed in. */
export function TimingBox({ timing }: { timing: SubmissionTiming }) {
  return (
    <StatBox
      id="early-submission"
      title="Scores by how early you submit"
      subtitle="Your average score by how long before the due date you handed the work in"
      sampleSize={timing.sample}
      emptyMessage="No timing pattern yet"
      emptyHint={`This needs at least 2 timing groups with ${DRIVER_MIN_GROUP} graded assignments each, from Canvas submission times, and ${CONFIDENCE_THRESHOLDS.low} graded scores in all.`}
      takeaway={timing.takeaway ?? undefined}
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Handed in</TableHead>
            <TableHead>Work</TableHead>
            <TableHead>Average</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {timing.buckets.map((b) => (
            <TableRow key={b.id}>
              <TableCell className="font-bold">{b.label}</TableCell>
              <TableCell className="tabular-nums text-muted-foreground">{b.count}</TableCell>
              <TableCell>
                {b.avg === null ? (
                  <span className="text-muted-foreground">—</span>
                ) : (
                  <div className="flex items-center gap-2">
                    <div
                      className="h-2 w-20 shrink-0 overflow-hidden rounded-full bg-muted"
                      role="img"
                      aria-label={`${b.label}: ${pct(b.avg)} average over ${b.count}`}
                    >
                      <div
                        className={b.count >= DRIVER_MIN_GROUP ? "h-full bg-primary" : "h-full bg-muted-foreground/40"}
                        style={{ width: `${Math.min(Math.max(b.avg, 0), 100)}%` }}
                      />
                    </div>
                    <span className="w-10 text-right tabular-nums">{pct(b.avg)}</span>
                    {b.count < DRIVER_MIN_GROUP && <span className="text-xs text-muted-foreground">too few</span>}
                  </div>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </StatBox>
  );
}

/** Your average by the day of the week the work was due. */
export function WeekdayBox({ weekday }: { weekday: WeekdayScores }) {
  return (
    <StatBox
      className="md:col-span-2"
      id="day-of-week"
      title="Scores by day of the week"
      subtitle="Your average on work by the weekday it was due"
      sampleSize={weekday.sample}
      emptyMessage="No weekday pattern yet"
      emptyHint={`This needs at least 2 weekdays with ${DRIVER_MIN_GROUP} graded assignments each, and ${CONFIDENCE_THRESHOLDS.low} graded scores in all.`}
      takeaway={weekday.takeaway ?? undefined}
    >
      <ul className="space-y-1.5">
        {weekday.rows.map((r) => {
          const mark = r === weekday.best ? "best" : r === weekday.worst ? "worst" : null;
          return (
            <li key={r.day} className="grid grid-cols-[5.5rem_1fr_auto] items-center gap-3">
              <span className={cn(mark && "font-bold")}>{r.day}</span>
              {r.avg === null ? (
                <span className="text-xs text-muted-foreground">Nothing due</span>
              ) : (
                <div
                  className="h-2.5 overflow-hidden rounded-full bg-muted"
                  role="img"
                  aria-label={`${r.day}: ${pct(r.avg)} average over ${r.count}`}
                >
                  <div
                    className={cn(
                      "h-full",
                      !r.solid ? "bg-muted-foreground/40" : mark === "worst" ? "bg-amber-500" : "bg-primary",
                    )}
                    style={{ width: `${Math.min(Math.max(r.avg, 0), 100)}%` }}
                  />
                </div>
              )}
              <span className="flex w-28 items-baseline justify-end gap-1.5 tabular-nums">
                {r.avg !== null && <span className={cn(mark && "font-bold")}>{pct(r.avg)}</span>}
                <span className="text-xs text-muted-foreground">
                  {r.count} {r.solid || r.count === 0 ? "" : "· too few"}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </StatBox>
  );
}
