"use client";

/**
 * The three Trends charts. Styled like the course page's GradeChart: thin lines, hairline grid, labels in text
 * colors (never the series color), a 2px ring round dots. Each one has a text summary for screen readers, and a
 * table of the same numbers is one click away. This file holds the legends, pickers and tables; the drawings are in
 * trajectory-plots.tsx, downloaded only when a chart comes on screen.
 */

import Link from "next/link";
import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { ChartFrame, ChartSkeleton } from "@/shared/components/chart-frame";
import { CourseDot } from "@/shared/components/course-chip";
import { nativeSelectClass } from "@/shared/ui/native-select";
import { cn } from "@/shared/lib/utils";
import { BUSY_WEEK_EXAMS, BUSY_WEEK_HOURS } from "@/shared/config";
import { groupByDay, type JournalEntryView } from "@/features/journal/lib/journal-view";
import { weekStartLabel, type ArcWeek, type RunningLine } from "@/features/insights/lib/trajectory";
import { MarkerPanel, type CourseLabel } from "@/features/journal/components/journal-parts";

/** The drawings, downloaded when a chart comes on screen. */
const RunningGradePlot = dynamic(() => import("./trajectory-plots").then((m) => m.RunningGradePlot), {
  loading: ChartSkeleton,
});
const SemesterArcPlot = dynamic(() => import("./trajectory-plots").then((m) => m.SemesterArcPlot), {
  loading: ChartSkeleton,
});
const GpaTrajectoryPlot = dynamic(() => import("./trajectory-plots").then((m) => m.GpaTrajectoryPlot), {
  loading: ChartSkeleton,
});

/** A "Show the numbers" fold under a chart, so nothing is only readable as a picture. */
function DataTable({ caption, head, rows }: { caption: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="text-xs">
      <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Show the numbers</summary>
      <div className="mt-2 max-h-48 overflow-auto rounded-sm border">
        <table className="w-full text-left tabular-nums">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 bg-muted">
            <tr>
              {head.map((h) => (
                <th key={h} scope="col" className="px-2 py-1 font-bold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t">
                {r.map((cell, j) => (
                  <td key={j} className="px-2 py-1">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

// ---------------------------------------------------------------------------

const MARKER_TOP = 28;

function MarkerLegend() {
  return (
    <li className="flex items-center gap-1.5">
      <span className="inline-block h-3.5 w-5 rounded-full bg-primary" aria-hidden /> Journal entry (click a number)
    </li>
  );
}

/** A grade is shown as at most 100%, however much extra credit lifts the real number. */
const cap100 = (v: number) => Math.min(100, v);
const END_LABEL_HEIGHT = 12;

/** Every course's running grade on one chart. Click a line (or a name above it) to pick that class. */
export function RunningGradeChart({
  lines,
  rows,
  timeZone,
  entries,
  courses,
}: {
  lines: RunningLine[];
  rows: Record<string, number>[];
  timeZone: string;
  /** Journal entries written during the chart's span. */
  entries: JournalEntryView[];
  courses: CourseLabel[];
}) {
  const groups = useMemo(() => groupByDay(entries, timeZone), [entries, timeZone]);
  const labels = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);
  const [open, setOpen] = useState<JournalEntryView[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const lastMarker = Math.max(0, ...groups.map((g) => g.at));
  const drawn = useMemo(() => lines.filter((l) => l.points.length > 0), [lines]);
  // Display only: the real grade is untouched, the chart just never shows more than 100%.
  const shownRows = useMemo(
    () =>
      rows.map((r) => {
        const out: Record<string, number> = { t: r.t };
        for (const l of drawn) if (r[l.courseId] !== undefined) out[l.courseId] = cap100(r[l.courseId]);
        return out;
      }),
    [rows, drawn],
  );
  const values = drawn.flatMap((l) => l.points.map((p) => cap100(p.percent)));
  const lo = Math.max(0, Math.floor((Math.min(...values) - 2) / 5) * 5);
  const hi = Math.min(100, Math.ceil((Math.max(...values) + 2) / 5) * 5);
  const step = hi - lo > 20 ? 10 : 5;
  const ticks = Array.from({ length: Math.floor((hi - lo) / step) + 1 }, (_, i) => lo + i * step);
  const fmtDate = (t: number) =>
    new Intl.DateTimeFormat("en-US", { timeZone, month: "short", day: "numeric" }).format(new Date(t));
  const summary = drawn
    .map(
      (l) =>
        `${l.code} ${cap100(l.points[0].percent).toFixed(1)}% to ${cap100(l.points[l.points.length - 1].percent).toFixed(1)}%`,
    )
    .join("; ");
  const selected = drawn.find((l) => l.courseId === selectedId) ?? null;
  const toggle = (courseId: string) => setSelectedId((cur) => (cur === courseId ? null : courseId));
  const faded = (courseId: string) => selected !== null && selected.courseId !== courseId;

  // Names at the line ends: a label sits level with its line's last grade, nudged apart where two ends are close.
  const chartHeight = 256;
  const plotHeight = chartHeight - (groups.length ? MARKER_TOP : 8) - 38;
  const unitsPerPixel = (hi - lo) / plotHeight;
  const ends = drawn
    .map((l) => ({
      id: l.courseId,
      t: l.points[l.points.length - 1].t,
      value: cap100(l.points[l.points.length - 1].percent),
    }))
    .sort((a, b) => b.value - a.value);
  const nudge = new Map<string, number>(); // pixels to move each label down
  let previous: number | null = null;
  for (const e of ends) {
    const wanted = e.value;
    const placed: number = previous === null ? wanted : Math.min(wanted, previous - END_LABEL_HEIGHT * unitsPerPixel);
    nudge.set(e.id, (wanted - placed) / unitsPerPixel);
    previous = placed;
  }

  return (
    <div className="space-y-3">
      <ul className="flex flex-wrap gap-x-2 gap-y-1 text-xs">
        {lines.map((l) => (
          <li key={l.courseId}>
            <button
              type="button"
              onClick={() => toggle(l.courseId)}
              aria-pressed={selectedId === l.courseId}
              disabled={l.points.length === 0}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-2 py-1 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default disabled:hover:bg-transparent",
                selectedId === l.courseId && "bg-muted font-bold",
                faded(l.courseId) && "opacity-50",
              )}
            >
              <CourseDot color={l.color} />
              {l.code}
              {l.points.length > 0 ? (
                <span className="text-muted-foreground tabular-nums">
                  {cap100(l.points[l.points.length - 1].percent).toFixed(1)}%
                </span>
              ) : (
                <span className="text-muted-foreground">no grades yet</span>
              )}
            </button>
          </li>
        ))}
        {groups.length > 0 && <MarkerLegend />}
      </ul>
      <div
        className={cn(
          "flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1 rounded-md border px-3 py-1.5 text-sm",
          !selected && "border-dashed text-xs text-muted-foreground",
        )}
        aria-live="polite"
      >
        {selected ? (
          <>
            <CourseDot color={selected.color} />
            <span className="min-w-0 font-bold">
              {selected.name}{" "}
              <span className="tabular-nums">
                {cap100(selected.points[selected.points.length - 1].percent).toFixed(1)}%
              </span>
            </span>
            <Link
              href={`/courses/${selected.courseId}?tab=assignments`}
              className="text-xs text-primary hover:underline"
            >
              Open course →
            </Link>
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="ml-auto text-xs text-muted-foreground hover:text-foreground"
            >
              Clear
            </button>
          </>
        ) : (
          "Click a line, or a course above, to pick it."
        )}
      </div>
      <ChartFrame size="lg" label={`Running grade by course. ${summary}`}>
        <RunningGradePlot
          shownRows={shownRows}
          top={groups.length ? MARKER_TOP : 8}
          groups={groups}
          lastMarker={lastMarker}
          fmtDate={fmtDate}
          faded={faded}
          lo={lo}
          hi={hi}
          ticks={ticks}
          drawn={drawn}
          ends={ends}
          nudge={nudge}
          selectedId={selectedId}
          hoverId={hoverId}
          onHover={setHoverId}
          onToggle={toggle}
          onOpenEntries={setOpen}
        />
      </ChartFrame>
      {open && <MarkerPanel entries={open} courses={labels} timeZone={timeZone} onClose={() => setOpen(null)} />}
      <DataTable
        caption="Running grade by course"
        head={["Date", ...drawn.map((l) => l.code)]}
        rows={shownRows.map((r) => [
          fmtDate(r.t),
          ...drawn.map((l) => (r[l.courseId] === undefined ? "" : r[l.courseId].toFixed(1) + "%")),
        ])}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------

/** The average score in each week, with the busy weeks drawn darker. */
export function SemesterArcChart({
  weeks,
  markers,
  courses,
  timeZone,
}: {
  weeks: ArcWeek[];
  /** Journal entries by the week they were written in (only weeks the chart shows). */
  markers: { week: number; entries: JournalEntryView[] }[];
  courses: CourseLabel[];
  timeZone: string;
}) {
  const labels = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);
  const [open, setOpen] = useState<JournalEntryView[] | null>(null);
  const fmtWeek = weekStartLabel;
  const summary = weeks
    .filter((w) => w.avg !== null)
    .map((w) => `week ${w.week} ${Math.round(w.avg!)}%${w.busy ? " (busy)" : ""}`)
    .join(", ");

  return (
    <div className="space-y-3">
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <li className="flex items-center gap-1.5">
          <span className="inline-block size-2.5 rounded-sm bg-primary" aria-hidden /> Busy week ({BUSY_WEEK_HOURS}+
          hours of work or {BUSY_WEEK_EXAMS}+ exams)
        </li>
        <li className="flex items-center gap-1.5">
          <span className="inline-block size-2.5 rounded-sm bg-primary/40" aria-hidden /> Lighter week
        </li>
        {markers.length > 0 && <MarkerLegend />}
      </ul>
      <ChartFrame size="md" label={`Average score by week of the semester: ${summary}`}>
        <SemesterArcPlot
          weeks={weeks}
          top={markers.length ? MARKER_TOP : 8}
          markers={markers}
          onOpenEntries={setOpen}
        />
      </ChartFrame>
      {open && <MarkerPanel entries={open} courses={labels} timeZone={timeZone} onClose={() => setOpen(null)} />}
      <DataTable
        caption="Average score by week"
        head={["Week", "Starts", "Average", "Scores", "Due", "Busy"]}
        rows={weeks.map((w) => [
          w.week,
          fmtWeek(w),
          w.avg === null ? "–" : `${w.avg.toFixed(1)}%`,
          w.scores,
          w.due,
          w.busy ? "Yes" : "",
        ])}
      />
    </div>
  );
}

export interface GpaLine {
  id: string;
  name: string;
  points: { week: number; gpa: number }[];
}

/** The semester GPA by week, with a switch to lay an earlier semester over it at the same week. */
export function GpaTrajectoryChart({
  current,
  others,
  scaleMax,
  history,
}: {
  current: GpaLine;
  /** Other semesters that have a GPA to compare. */
  others: GpaLine[];
  /** The highest GPA the student's scale awards, so the chart never assumes 4.0. */
  scaleMax: number;
  /** Where each semester's GPA ended up (including this one), shown as bars when there are 3 or more. */
  history: { id: string; name: string; gpa: number }[];
}) {
  const [compareId, setCompareId] = useState<string>("");
  const compare = others.find((o) => o.id === compareId) ?? null;

  const weeks = new Map<number, { week: number; current?: number; compare?: number }>();
  for (const p of current.points) weeks.set(p.week, { week: p.week, current: p.gpa });
  if (compare)
    for (const p of compare.points) weeks.set(p.week, { ...(weeks.get(p.week) ?? { week: p.week }), compare: p.gpa });
  const rows = [...weeks.values()].sort((a, b) => a.week - b.week);

  const values = [...current.points, ...(compare?.points ?? [])].map((p) => p.gpa);
  const lo = Math.max(0, Math.floor((Math.min(...values) - 0.25) * 2) / 2);
  const hi = Math.max(scaleMax, Math.ceil(Math.max(...values) * 2) / 2);
  const last = current.points[current.points.length - 1];

  return (
    <div className="space-y-3">
      {others.length > 0 && (
        <label className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground">Compare with</span>
          <select className={nativeSelectClass} value={compareId} onChange={(e) => setCompareId(e.target.value)}>
            <option value="">Nothing</option>
            {others.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <li className="flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 bg-primary" aria-hidden /> {current.name}
        </li>
        {compare && (
          <li className="flex items-center gap-1.5">
            <span className="inline-block w-4 border-t-2 border-dashed border-muted-foreground" aria-hidden />
            {compare.name}
          </li>
        )}
      </ul>
      <ChartFrame
        size="sm"
        label={`Semester GPA by week, ${current.points[0].gpa.toFixed(2)} in week ${current.points[0].week} to ${last.gpa.toFixed(2)} in week ${last.week}`}
      >
        <GpaTrajectoryPlot rows={rows} lo={lo} hi={hi} current={current} compare={compare} last={last} />
      </ChartFrame>
      {history.length >= 3 && (
        <div className="space-y-1.5">
          <p className="label-caps">Semester over semester</p>
          <ul className="space-y-1">
            {history.map((h) => (
              <li key={h.id} className="grid grid-cols-[7rem_1fr_2.5rem] items-center gap-2 text-xs">
                <span className="truncate" title={h.name}>
                  {h.name}
                </span>
                <span className="h-2 overflow-hidden rounded-full bg-muted">
                  <span
                    className="block h-full rounded-full bg-primary"
                    style={{ width: `${Math.min(100, (h.gpa / scaleMax) * 100)}%` }}
                  />
                </span>
                <span className="tabular-nums">{h.gpa.toFixed(2)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <DataTable
        caption="Semester GPA by week"
        head={["Week", current.name, ...(compare ? [compare.name] : [])]}
        rows={rows.map((r) => [
          r.week,
          r.current === undefined ? "" : r.current.toFixed(2),
          ...(compare ? [r.compare === undefined ? "" : r.compare.toFixed(2)] : []),
        ])}
      />
    </div>
  );
}
