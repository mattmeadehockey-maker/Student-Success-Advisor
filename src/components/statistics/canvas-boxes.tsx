import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DRIVER_MIN_GROUP } from "@/lib/stats/constants";
import type { DifficultyTrend, RealStrengths, StrengthItem, SubmissionTiming } from "@/lib/stats/canvas-data";
import { CourseLink, GapBar, pct, signed } from "./driver-parts";
import { StatBox } from "./stat-box";

/** Section 3: your average by how early the work was handed in. */
export function TimingBox({ timing }: { timing: SubmissionTiming }) {
  return (
    <StatBox
      className="md:col-span-2 xl:col-span-1"
      id="early-submission"
      title="Scores by how early you submit"
      subtitle="Your average score by how long before the deadline you handed the work in"
      sampleSize={timing.sample}
      emptyMessage="No timing pattern yet"
      emptyHint={`This needs at least 2 timing groups with ${DRIVER_MIN_GROUP} graded assignments each, from Canvas submission times, and 5 graded scores in all.`}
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

/** One assignment's class spread: low to high, the middle half darker, the median marked, and your score on top. */
function Spread({ item, lo }: { item: StrengthItem; lo: number }) {
  const at = (v: number) => `${((Math.min(Math.max(v, lo), 100) - lo) / (100 - lo)) * 100}%`;
  const width = (a: number, b: number) => `${((Math.min(b, 100) - Math.max(a, lo)) / (100 - lo)) * 100}%`;
  return (
    <div
      className="relative h-4 rounded-sm bg-muted/50"
      role="img"
      aria-label={`${item.title}: class low ${pct(item.classMin)}, median ${pct(item.classMedian)}, high ${pct(item.classMax)}; you ${pct(item.you)}`}
    >
      <div
        className="absolute inset-y-1.5 rounded-full bg-muted-foreground/30"
        style={{ left: at(item.classMin), width: width(item.classMin, item.classMax) }}
      />
      <div
        className="absolute inset-y-1 rounded-sm bg-muted-foreground/50"
        style={{ left: at(item.classQ1), width: width(item.classQ1, item.classQ3), minWidth: 2 }}
      />
      <div
        className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-foreground/70"
        style={{ left: at(item.classMedian) }}
      />
      <div
        className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary ring-2 ring-card"
        style={{ left: at(item.you) }}
      />
    </div>
  );
}

/** Section 3: each course's average minus the class average, and the class's spread on every assignment. */
export function StrengthsBox({ strengths }: { strengths: RealStrengths }) {
  const scale = Math.max(10, ...strengths.courses.map((c) => Math.abs(c.diff)));
  return (
    <StatBox
      wide
      id="vs-class"
      title="You vs the class average"
      subtitle="Your average minus the class average, on the assignments where Canvas shares the class's scores"
      sampleSize={strengths.sample}
      emptyMessage="No class comparison yet"
      emptyHint="Canvas shares class scores only when the instructor allows it. This needs a course with at least 3 such graded assignments, and 5 graded scores in all."
      takeaway={strengths.takeaway ?? undefined}
    >
      <div className="space-y-2">
        <ul className="divide-y">
          {strengths.courses.map((c) => {
            const lo = Math.max(0, Math.floor(Math.min(...c.items.flatMap((i) => [i.classMin, i.you])) / 10) * 10);
            return (
              <li key={c.courseId} className="py-2 first:pt-0 last:pb-0">
                <details className="group">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="w-24 shrink-0">
                      <CourseLink courseId={c.courseId} code={c.code} color={c.color} />
                    </span>
                    <GapBar
                      value={c.diff}
                      max={scale}
                      label={`${c.code}: ${signed(c.diff)} points against the class average`}
                    />
                    <span className="text-xs text-muted-foreground">
                      you {pct(c.you)} · class {pct(c.classAvg)} · {c.count} assignments
                    </span>
                    <span className="ml-auto text-xs text-muted-foreground">
                      <span className="group-open:hidden">Show assignments</span>
                      <span className="hidden group-open:inline">Hide</span>
                    </span>
                  </summary>
                  <div className="mt-2 space-y-1.5 rounded-md bg-muted/30 p-3">
                    <p className="text-xs text-muted-foreground">
                      For each assignment: the grey bar runs from the class low to the class high, the darker part is
                      the middle half of the class, the line is the median, and the dot is you.
                    </p>
                    <ul className="space-y-1.5">
                      {c.items.map((i) => (
                        <li
                          key={i.itemId}
                          className="grid grid-cols-1 items-center gap-x-3 gap-y-0.5 sm:grid-cols-[minmax(6rem,12rem)_1fr_7.5rem]"
                        >
                          <span className="min-w-0 truncate" title={i.title}>
                            {i.title}
                          </span>
                          <Spread item={i} lo={lo} />
                          <span className="text-xs tabular-nums text-muted-foreground sm:text-right">
                            you {pct(i.you)} · mid {pct(i.classMedian)}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <p className="text-[11px] text-muted-foreground tabular-nums">Scale: {lo}% to 100%</p>
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
        {strengths.tooFew.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Not compared (fewer than 3 graded assignments with class scores):{" "}
            {strengths.tooFew.map((t) => `${t.code} (${t.count})`).join(", ")}.
          </p>
        )}
      </div>
    </StatBox>
  );
}

/** One row of the grid: three numbers and what changed. */
function GridRow({ label, first, second, change }: { label: string; first: string; second: string; change: string }) {
  return (
    <>
      <div role="rowheader" className="font-bold">
        {label}
      </div>
      <div role="cell" className="text-right tabular-nums">
        {first}
      </div>
      <div role="cell" className="text-right tabular-nums">
        {second}
      </div>
      <div role="cell" className="text-right font-bold tabular-nums">
        {change}
      </div>
    </>
  );
}

/** The change in your average from the first half of the semester to the second, next to the class's own change. */
export function DifficultyBox({ trend }: { trend: DifficultyTrend | null }) {
  const gapFirst = trend ? trend.firstHalf.avg - trend.firstHalf.classAvg : 0;
  const gapSecond = trend ? trend.secondHalf.avg - trend.secondHalf.classAvg : 0;
  return (
    <StatBox
      className="md:col-span-2 xl:col-span-1"
      id="difficulty"
      title="Did the work get harder, or did you change?"
      subtitle={`First half of the semester compared with the second, using only assignments where Canvas shows the class average${
        trend
          ? ` (${trend.firstHalf.count} in the first half, ${trend.secondHalf.count} in the second). "Gap" is you minus the class: plus means ahead, minus means behind.`
          : "."
      }`}
      sampleSize={trend?.sample ?? 0}
      emptyMessage="Not enough class averages yet"
      emptyHint={`This needs ${DRIVER_MIN_GROUP} graded assignments with class averages in each half of the semester (Canvas shares them only when the instructor allows), and 5 graded scores in all.`}
      takeaway={trend?.takeaway ?? undefined}
    >
      {trend && (
        <div
          role="table"
          aria-label="Your average and the class average, first half against second half"
          className="grid grid-cols-[auto_repeat(3,minmax(0,1fr))] items-baseline gap-x-3 gap-y-2"
        >
          <div role="row" className="col-span-full grid grid-cols-subgrid text-xs text-muted-foreground">
            <span role="columnheader" />
            <span role="columnheader" className="text-right">
              First half
            </span>
            <span role="columnheader" className="text-right">
              Second half
            </span>
            <span role="columnheader" className="text-right">
              Change
            </span>
          </div>
          <div role="row" className="col-span-full grid grid-cols-subgrid">
            <GridRow
              label="You"
              first={pct(trend.firstHalf.avg)}
              second={pct(trend.secondHalf.avg)}
              change={signed(trend.rawChange)}
            />
          </div>
          <div role="row" className="col-span-full grid grid-cols-subgrid">
            <GridRow
              label="Class"
              first={pct(trend.firstHalf.classAvg)}
              second={pct(trend.secondHalf.classAvg)}
              change={signed(trend.classChange)}
            />
          </div>
          <div role="row" className="col-span-full grid grid-cols-subgrid border-t pt-2">
            <GridRow label="Gap" first={signed(gapFirst)} second={signed(gapSecond)} change={signed(trend.youChange)} />
          </div>
        </div>
      )}
    </StatBox>
  );
}
