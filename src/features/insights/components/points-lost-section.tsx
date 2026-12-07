import Link from "next/link";
import { CourseDot } from "@/shared/components/course-chip";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { getStatisticsContext } from "@/shared/data/statistics";
import { type GpaWaterfall } from "@/features/insights/lib/points-lost";
import { CourseLink, pct } from "./driver-parts";
import { StatBox } from "@/shared/components/stat-box";
import { CONFIDENCE_THRESHOLDS } from "@/shared/config";
import { byKindFor, pointsLostFor, waterfallFor } from "@/shared/data/cached-stats";

const points = (n: number) => (Math.round(n * 10) / 10).toFixed(1);

const Track = ({ children }: { children: React.ReactNode }) => (
  <div className="relative h-5 rounded-sm bg-muted/60">{children}</div>
);

/** A line at one value on a Track. */
const Marker = ({ left, label }: { left: string; label: string }) => (
  <div
    className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-primary"
    style={{ left }}
    role="img"
    aria-label={label}
  />
);

/**
 * The GPA steps as floating bars on one shared scale. The scale starts just under the GPA, not at 0,
 * so small steps stay visible; the two ends are marked with a line, not drawn as bars.
 */
function Waterfall({ data }: { data: GpaWaterfall }) {
  const gpa = data.gpa!;
  const lo = Math.max(0, Math.floor((gpa - 0.1) * 10) / 10);
  const range = Math.max(data.top - lo, 0.1);
  const at = (value: number) => `${((value - lo) / range) * 100}%`;

  // Each step starts where the one above it ended.
  const rows = data.steps.map((s, i) => {
    const before = data.top - data.steps.slice(0, i).reduce((sum, x) => sum + x.loss, 0);
    return { ...s, before, after: before - s.loss };
  });

  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-[6.5rem_1fr_3rem] sm:grid-cols-[minmax(7rem,10rem)_1fr_3.5rem] items-center gap-x-3 gap-y-1.5">
        <span className="text-xs text-muted-foreground">Top of your scale</span>
        <Track>
          <Marker left={at(data.top)} label={`Top of your scale: ${data.top.toFixed(2)}`} />
        </Track>
        <span className="text-right tabular-nums">{data.top.toFixed(2)}</span>

        {rows.map((s) => (
          <WaterfallRow key={s.courseId} s={s} at={at} lo={lo} range={range} />
        ))}

        <span className="font-bold">Semester GPA</span>
        <Track>
          <Marker left={at(gpa)} label={`Semester GPA: ${gpa.toFixed(2)}`} />
        </Track>
        <span className="text-right font-bold tabular-nums">{gpa.toFixed(2)}</span>
      </div>
      <div className="grid grid-cols-[6.5rem_1fr_3rem] sm:grid-cols-[minmax(7rem,10rem)_1fr_3.5rem] gap-x-3 text-[11px] text-muted-foreground">
        <span />
        <span className="flex justify-between tabular-nums">
          <span>{lo.toFixed(1)}</span>
          <span>{data.top.toFixed(1)}</span>
        </span>
        <span />
      </div>
      <p className="text-xs text-muted-foreground">
        {lo > 0 ? `The scale starts at ${lo.toFixed(1)} so small steps show. ` : ""}
        Each course&apos;s step is weighted by its credits ({data.credits} counted).
        {data.skipped.length > 0 && <> Not counted: {data.skipped.map((k) => `${k.code} (${k.reason})`).join(", ")}.</>}
      </p>
    </div>
  );
}

function WaterfallRow({
  s,
  at,
  lo,
  range,
}: {
  s: GpaWaterfall["steps"][number] & { before: number; after: number };
  at: (v: number) => string;
  lo: number;
  range: number;
}) {
  const width = (s.loss / range) * 100;
  return (
    <>
      <span className="min-w-0 truncate">
        <Link
          href={`/courses/${s.courseId}`}
          className="inline-flex items-center gap-2 font-bold hover:text-primary hover:underline"
          title={`${s.name}: ${s.letter}, ${s.credits} credits`}
        >
          <CourseDot color={s.color} />
          {s.code}
        </Link>{" "}
        <span className="text-xs text-muted-foreground">{s.letter}</span>
      </span>
      <div className="relative h-5 rounded-sm bg-muted/60">
        {s.loss > 0 && (
          <div
            className="absolute inset-y-0.5 min-w-0.5 rounded-sm bg-amber-500"
            style={{ left: at(Math.max(s.after, lo)), width: `${width}%` }}
            role="img"
            aria-label={`${s.code} takes ${s.loss.toFixed(2)} off the GPA, from ${s.before.toFixed(2)} to ${s.after.toFixed(2)}`}
          />
        )}
      </div>
      <span className="text-right tabular-nums">{s.loss > 0 ? `−${s.loss.toFixed(2)}` : "0.00"}</span>
    </>
  );
}

/** Section 4: where the GPA and the final grades lose points. */
export async function PointsLostSection({ semesterId, only }: { semesterId: string | undefined; only?: string }) {
  const ctx = await getStatisticsContext(semesterId);
  const waterfall = waterfallFor(ctx);
  const lost = pointsLostFor(ctx);
  const byType = byKindFor(ctx);

  const boxes: Record<string, React.ReactNode> = {
    "gpa-lost": (
      <StatBox
        className="md:col-span-2 xl:col-span-2"
        id="gpa-lost"
        title="GPA lost by course"
        subtitle="From the top of your scale down to this semester's GPA, one course at a time"
        sampleSize={waterfall.sample}
        emptyMessage="No semester GPA yet"
        emptyHint={`This needs a course with credits and at least ${CONFIDENCE_THRESHOLDS.low} graded scores in the courses that count.`}
        takeaway={waterfall.takeaway ?? undefined}
        link={{ href: "/courses", label: "See your GPA on Courses" }}
      >
        {waterfall.gpa !== null && <Waterfall data={waterfall} />}
      </StatBox>
    ),
    "assignment-types": (
      <StatBox
        className="md:col-span-2 xl:col-span-1"
        id="assignment-types"
        title="Scores by kind of work"
        subtitle="Your average, and how many of your lost points sit in each"
        sampleSize={byType.sample}
        takeaway={byType.takeaway ?? undefined}
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kind of work</TableHead>
              <TableHead>Average</TableHead>
              <TableHead title="Share of all the points you've lost">Lost</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {byType.rows.map((r) => (
              <TableRow key={r.type}>
                <TableCell>
                  <span className="font-bold">{r.label}</span>{" "}
                  <span className="text-xs text-muted-foreground">({r.count})</span>
                </TableCell>
                <TableCell className="tabular-nums">{pct(r.avg)}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <div
                      className="h-2 w-16 shrink-0 overflow-hidden rounded-full bg-muted"
                      role="img"
                      aria-label={`${r.label}: ${pct(r.lostShare)} of your lost points`}
                    >
                      <div className="h-full bg-amber-500" style={{ width: `${Math.min(r.lostShare, 100)}%` }} />
                    </div>
                    <span className="w-9 text-right tabular-nums">{pct(r.lostShare)}</span>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </StatBox>
    ),
    "costliest-assignments": (
      <StatBox
        wide
        id="costliest-assignments"
        title="Assignments that cost you the most"
        subtitle="The graded assignments that cost the most of their course's final grade"
        sampleSize={lost.top.length > 0 ? lost.sample : 0}
        emptyMessage="No lost points to rank yet"
        emptyHint={`This needs at least ${CONFIDENCE_THRESHOLDS.low} graded scores, with some points lost on them.`}
        takeaway={lost.takeaway ?? undefined}
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-8">#</TableHead>
              <TableHead>Assignment</TableHead>
              <TableHead>Course</TableHead>
              <TableHead>Score</TableHead>
              <TableHead title="Share of the course's final grade this assignment is worth">Worth</TableHead>
              <TableHead title="Points of the course's final grade it cost you">Points lost</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lost.top.map((item, i) => (
              <TableRow key={item.itemId}>
                <TableCell className="tabular-nums text-muted-foreground">{i + 1}</TableCell>
                <TableCell className="max-w-72 whitespace-normal">
                  <Link
                    href={`/courses/${item.courseId}?tab=assignments`}
                    className="font-bold hover:text-primary hover:underline"
                    title="Open this course's assignments"
                  >
                    {item.title}
                  </Link>
                  <p className="text-xs text-muted-foreground">{item.categoryName}</p>
                </TableCell>
                <TableCell>
                  <CourseLink courseId={item.courseId} code={item.code} color={item.color} />
                </TableCell>
                <TableCell className="tabular-nums">{pct(item.percent)}</TableCell>
                <TableCell className="tabular-nums">{points(item.share)}%</TableCell>
                <TableCell className="font-bold tabular-nums">−{points(item.lost)} pts</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </StatBox>
    ),
  };
  return only ? (boxes[only] ?? null) : <>{Object.values(boxes)}</>;
}
