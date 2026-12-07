import { getStatisticsContext } from "@/shared/data/statistics";
import { entriesBetween } from "@/features/journal/lib/journal-view";
import {
  gpaByWeek,
  gpaImpact,
  gpaImpactTakeaway,
  mergeRunningLines,
  runningGrades,
  runningTakeaway,
} from "@/features/insights/lib/trajectory";
import { DirectionList } from "./direction-list";
import { GpaTrajectoryChart, RunningGradeChart, SemesterArcChart } from "./trajectory-charts";
import { StatBox } from "@/shared/components/stat-box";
import { DIRECTION_MIN_SCORES } from "@/shared/config";
import { arcFor, directionFor, journalByWeekFor } from "@/shared/data/cached-stats";

/**
 * Insights → Trends: every class's grade over time, the semester's arc (average score by week), the GPA week by week,
 * and which classes are improving or slipping. Journal entries are numbered markers on the first two charts.
 */
export async function TrendsSection({ semesterId, only }: { semesterId: string | undefined; only?: string }) {
  const ctx = await getStatisticsContext(semesterId);
  const now = new Date();
  const scored = { timeZone: ctx.timeZone, semesterStart: ctx.semesterStart };

  const lines = runningGrades(ctx.courses, now);
  const canTrend = lines.some((l) => l.points.length >= 2);

  // Journal markers: entries inside the span each chart covers.
  const firstGrade = Math.min(...lines.flatMap((l) => l.points.map((p) => p.t)));
  const runningEntries = Number.isFinite(firstGrade) ? entriesBetween(ctx.journal, firstGrade, now.getTime()) : [];
  const courseLabels = ctx.allCourses.map((c) => ({ id: c.id, code: c.code, color: c.color }));
  const arc = arcFor(ctx);
  const arcWeeks = new Set(arc.weeks.map((w) => w.week));
  const arcMarkers = [...journalByWeekFor(ctx)]
    .filter(([week]) => arcWeeks.has(week))
    .map(([week, entries]) => ({ week, entries }))
    .sort((a, b) => a.week - b.week);

  const direction = directionFor(ctx);
  const current = gpaByWeek(ctx.courses, ctx.scaleRows, scored, now);
  const others = ctx.otherSemesters
    .map((s) => ({
      id: s.id,
      name: s.name,
      points: gpaByWeek(s.courses, ctx.scaleRows, { timeZone: ctx.timeZone, semesterStart: s.semesterStart }, now)
        .points,
    }))
    .filter((s) => s.points.length > 0);
  const scaleMax = Math.max(...ctx.scaleRows.map((r) => r.points), 0) || 4;
  // Oldest semester first. The student's list runs newest first.
  const finalGpa = new Map<string, number>(others.map((o) => [o.id, o.points[o.points.length - 1].gpa]));
  if (ctx.selected && current.points.length > 0)
    finalGpa.set(ctx.selected.id, current.points[current.points.length - 1].gpa);
  const history = [...ctx.semesters]
    .reverse()
    .filter((s) => finalGpa.has(s.id))
    .map((s) => ({ id: s.id, name: s.name, gpa: finalGpa.get(s.id)! }));

  const boxes: Record<string, React.ReactNode> = {
    "grade-over-time": (
      <StatBox
        wide
        id="grade-over-time"
        title="Grade by course over time"
        subtitle="Each line is a course's grade as it stood after every score posted"
        sampleSize={ctx.scoredCount}
        takeaway={runningTakeaway(lines) ?? undefined}
        link={{ href: "/courses", label: "Open a course for its forecast" }}
      >
        {canTrend ? (
          <RunningGradeChart
            lines={lines}
            rows={mergeRunningLines(lines)}
            timeZone={ctx.timeZone}
            entries={runningEntries}
            courses={courseLabels}
          />
        ) : (
          <p className="text-muted-foreground">Not enough graded work for a trend yet.</p>
        )}
      </StatBox>
    ),
    "weekly-average": (
      <StatBox
        id="weekly-average"
        title="Average score by week"
        subtitle="Average score by week, across every course"
        sampleSize={ctx.scoredCount}
        takeaway={arc.takeaway ?? undefined}
        link={{ href: "/planner/plan?view=month", label: "See your weeks in the Planner" }}
      >
        {arc.weeks.some((w) => w.avg !== null) ? (
          <SemesterArcChart weeks={arc.weeks} markers={arcMarkers} courses={courseLabels} timeZone={ctx.timeZone} />
        ) : (
          <p className="text-muted-foreground">No graded work to average yet.</p>
        )}
      </StatBox>
    ),
    "gpa-over-time": (
      <StatBox
        id="gpa-over-time"
        title="GPA over time"
        subtitle="This semester's GPA at the end of each week"
        sampleSize={ctx.scoredCount}
        takeaway={gpaImpactTakeaway(gpaImpact(ctx.courses, ctx.scaleRows, now)) ?? undefined}
        link={{ href: "/courses", label: "See your GPA on Courses" }}
      >
        {current.points.length > 0 && ctx.selected ? (
          <GpaTrajectoryChart
            current={{ id: ctx.selected.id, name: ctx.selected.name, points: current.points }}
            others={others}
            scaleMax={scaleMax}
            history={history}
          />
        ) : (
          <p className="text-muted-foreground">
            A GPA needs at least one graded course with credits. Add credits to your courses to see it here.
          </p>
        )}
      </StatBox>
    ),
    "improving-or-slipping": (
      <StatBox
        id="improving-or-slipping"
        title="Improving or slipping, by course"
        subtitle="Your older scores in each course against your newer ones"
        sampleSize={direction.rows.length > 0 ? direction.sample : 0}
        emptyMessage="No course has enough scores yet"
        emptyHint={`Each course needs at least ${DIRECTION_MIN_SCORES} graded scores to compare.`}
        takeaway={direction.takeaway ?? undefined}
        link={{ href: "/courses", label: "Open a course" }}
      >
        <DirectionList rows={direction.rows} />
      </StatBox>
    ),
  };
  return only ? (boxes[only] ?? null) : <>{Object.values(boxes)}</>;
}
