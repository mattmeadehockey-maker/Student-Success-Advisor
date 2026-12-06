"use client";

/**
 * The three charts of Section 2. Styled like the course page's GradeChart: thin lines, hairline grid,
 * labels in text colors (never the series color), a 2px ring round dots. Each one has a text summary for
 * screen readers, and a table of the same numbers is one click away.
 */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CourseDot } from "@/shared/components/course-chip";
import { nativeSelectClass } from "@/shared/ui/native-select";
import { cn } from "@/shared/lib/utils";
import { BUSY_WEEK_EXAMS, BUSY_WEEK_HOURS } from "@/shared/config";
import { groupByDay, type JournalEntryView } from "@/features/journal/lib/journal-view";
import type { ArcWeek, RunningLine } from "@/features/insights/lib/trajectory";
import { MarkerPanel, type CourseLabel } from "@/features/journal/components/journal-parts";

const AXIS_TICK = { fontSize: 11, fill: "var(--muted-foreground)" };
const AXIS_LINE = { stroke: "var(--border)" };

function TooltipBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-sm border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-sm">{children}</div>
  );
}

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

/** A numbered circle at the top of a chart for journal entries; click it (or press Enter) to read them. */
function MarkerBadge({
  viewBox,
  text,
  label,
  onSelect,
}: {
  viewBox?: { x?: number; y?: number };
  text: string;
  label: string;
  onSelect: () => void;
}) {
  const x = viewBox?.x ?? 0;
  const y = viewBox?.y ?? 0;
  const width = Math.max(18, text.length * 7 + 8);
  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={label}
      style={{ cursor: "pointer" }}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
    >
      <rect
        x={x - width / 2}
        y={y - 20}
        width={width}
        height={16}
        rx={8}
        fill="var(--primary)"
        stroke="var(--card)"
        strokeWidth={2}
      />
      <text x={x} y={y - 8.5} textAnchor="middle" fontSize={10} fontWeight={700} fill="var(--primary-foreground)">
        {text}
      </text>
    </g>
  );
}

const MARKER_LINE = { stroke: "var(--muted-foreground)", strokeOpacity: 0.6, strokeDasharray: "3 3" } as const;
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
      <div className="h-64" role="img" aria-label={`Running grade by course. ${summary}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={shownRows} margin={{ top: groups.length ? MARKER_TOP : 8, right: 64, bottom: 4, left: 0 }}>
            <CartesianGrid stroke="var(--border)" strokeOpacity={0.6} vertical={false} />
            <XAxis
              dataKey="t"
              type="number"
              scale="time"
              domain={["dataMin", (max: number) => Math.max(max, lastMarker)]}
              tickFormatter={fmtDate}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={AXIS_LINE}
              minTickGap={40}
            />
            <YAxis
              domain={[lo, hi]}
              ticks={ticks}
              width={40}
              tickFormatter={(v: number) => `${v}%`}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
              allowDataOverflow
            />
            <Tooltip
              cursor={{ stroke: "var(--border)", strokeWidth: 1 }}
              isAnimationActive={false}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const row = payload[0].payload as Record<string, number>;
                const focus = hoverId ?? selectedId;
                return (
                  <TooltipBox>
                    <div className="text-muted-foreground">{fmtDate(row.t)}</div>
                    {drawn
                      .filter((l) => row[l.courseId] !== undefined)
                      .map((l) => (
                        <div
                          key={l.courseId}
                          className={cn(
                            "flex items-center gap-1.5 tabular-nums",
                            focus !== null && focus !== l.courseId && "opacity-60",
                            focus === l.courseId && "font-bold",
                          )}
                        >
                          <CourseDot color={l.color} />
                          {l.name} {row[l.courseId].toFixed(1)}%
                        </div>
                      ))}
                    <div className="mt-1 text-muted-foreground">Click a line to pick that course</div>
                  </TooltipBox>
                );
              }}
            />
            {groups.map((g) => {
              const text = g.entries.map((e) => e.number).join(", ");
              return (
                <ReferenceLine
                  key={g.day}
                  x={g.at}
                  {...MARKER_LINE}
                  label={{
                    position: "top",
                    content: (p) => (
                      <MarkerBadge
                        viewBox={p.viewBox as { x?: number; y?: number } | undefined}
                        text={text}
                        label={`Journal ${g.entries.length === 1 ? "entry" : "entries"} ${text}`}
                        onSelect={() => setOpen(g.entries)}
                      />
                    ),
                  }}
                />
              );
            })}
            {/* The picked line is drawn last so it sits on top of the others. */}
            {[...drawn]
              .sort((a, b) => Number(a.courseId === selectedId) - Number(b.courseId === selectedId))
              .map((l) => {
                const end = ends.find((e) => e.id === l.courseId)!;
                const isSelected = l.courseId === selectedId;
                return (
                  <Line
                    key={l.courseId}
                    type="linear"
                    dataKey={l.courseId}
                    stroke={l.color}
                    strokeWidth={isSelected ? 3.5 : 2}
                    strokeOpacity={faded(l.courseId) ? 0.2 : 1}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    connectNulls
                    isAnimationActive={false}
                    dot={false}
                    style={{ cursor: "pointer" }}
                    onClick={() => toggle(l.courseId)}
                    onMouseEnter={() => setHoverId(l.courseId)}
                    onMouseLeave={() => setHoverId(null)}
                    label={(p: { x?: number | string; y?: number | string; index?: number }) => {
                      const row = shownRows[p.index ?? -1];
                      if (!row || row.t !== end.t || typeof p.x !== "number" || typeof p.y !== "number")
                        return <g key={p.index} />;
                      return (
                        <text
                          key="end"
                          x={p.x + 8}
                          y={p.y + (nudge.get(l.courseId) ?? 0) + 4}
                          fontSize={11}
                          fontWeight={isSelected ? 700 : 400}
                          fill="var(--foreground)"
                          fillOpacity={faded(l.courseId) ? 0.35 : 1}
                          style={{ cursor: "pointer" }}
                          onClick={() => toggle(l.courseId)}
                        >
                          {l.code}
                        </text>
                      );
                    }}
                    activeDot={{
                      r: 4,
                      fill: l.color,
                      stroke: "var(--card)",
                      strokeWidth: 2,
                      style: { cursor: "pointer" },
                      onClick: () => toggle(l.courseId),
                    }}
                  />
                );
              })}
          </LineChart>
        </ResponsiveContainer>
      </div>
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
  const router = useRouter();
  const labels = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);
  const [open, setOpen] = useState<JournalEntryView[] | null>(null);
  const busy = weeks.filter((w) => w.busy);
  const fmtWeek = (w: ArcWeek) =>
    new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" }).format(
      new Date(`${w.weekStart}T00:00:00Z`),
    );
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
      <div className="h-56" role="img" aria-label={`Average score by week of the semester: ${summary}`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={weeks}
            margin={{ top: markers.length ? MARKER_TOP : 8, right: 8, bottom: 4, left: 0 }}
            barCategoryGap="20%"
          >
            <CartesianGrid stroke="var(--border)" strokeOpacity={0.6} vertical={false} />
            {markers.map((m) => {
              const text = m.entries.map((e) => e.number).join(", ");
              return (
                <ReferenceLine
                  key={m.week}
                  x={m.week}
                  {...MARKER_LINE}
                  label={{
                    position: "top",
                    content: (p) => (
                      <MarkerBadge
                        viewBox={p.viewBox as { x?: number; y?: number } | undefined}
                        text={text}
                        label={`Journal ${m.entries.length === 1 ? "entry" : "entries"} ${text}, week ${m.week}`}
                        onSelect={() => setOpen(m.entries)}
                      />
                    ),
                  }}
                />
              );
            })}
            {busy.map((w) => (
              <ReferenceArea key={w.week} x1={w.week} x2={w.week} fill="var(--muted)" fillOpacity={0.7} stroke="none" />
            ))}
            <XAxis
              dataKey="week"
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={AXIS_LINE}
              label={{
                value: "Week of the semester",
                position: "insideBottom",
                offset: -2,
                fontSize: 10,
                fill: "var(--muted-foreground)",
              }}
              height={34}
            />
            <YAxis
              domain={[0, 100]}
              width={40}
              tickFormatter={(v: number) => `${v}%`}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              cursor={{ fill: "var(--muted)", fillOpacity: 0.5 }}
              isAnimationActive={false}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const w = payload[0].payload as ArcWeek;
                return (
                  <TooltipBox>
                    <div className="font-bold">
                      Week {w.week} <span className="font-normal text-muted-foreground">from {fmtWeek(w)}</span>
                    </div>
                    <div className="tabular-nums">
                      {w.avg === null
                        ? "Nothing graded yet"
                        : `${w.avg.toFixed(1)}% average on ${w.scores} graded score${w.scores === 1 ? "" : "s"}`}
                    </div>
                    <div className="text-muted-foreground">
                      {w.due} due{w.exams > 0 ? `, ${w.exams} exam${w.exams === 1 ? "" : "s"}` : ""}
                      {w.busy ? " · busy week" : ""}
                    </div>
                    <div className="mt-1 text-muted-foreground">Click the bar to open that month in the Calendar</div>
                  </TooltipBox>
                );
              }}
            />
            <Bar
              dataKey="avg"
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
              style={{ cursor: "pointer" }}
              onClick={(_, index) => {
                const w = weeks[index];
                if (w) router.push(`/planner/calendar?month=${w.weekStart.slice(0, 7)}`);
              }}
            >
              {weeks.map((w) => (
                <Cell key={w.week} fill="var(--primary)" fillOpacity={w.busy ? 1 : 0.4} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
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
      <div
        className="h-48"
        role="img"
        aria-label={`Semester GPA by week, ${current.points[0].gpa.toFixed(2)} in week ${current.points[0].week} to ${last.gpa.toFixed(2)} in week ${last.week}`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
            <CartesianGrid stroke="var(--border)" strokeOpacity={0.6} vertical={false} />
            <XAxis
              dataKey="week"
              type="number"
              domain={["dataMin", "dataMax"]}
              allowDecimals={false}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={AXIS_LINE}
              tickFormatter={(w: number) => `W${w}`}
              minTickGap={16}
            />
            <YAxis
              domain={[lo, hi]}
              width={36}
              tickFormatter={(v: number) => v.toFixed(1)}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              cursor={{ stroke: "var(--border)", strokeWidth: 1 }}
              isAnimationActive={false}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const row = payload[0].payload as { week: number; current?: number; compare?: number };
                return (
                  <TooltipBox>
                    <div className="text-muted-foreground">Week {row.week}</div>
                    {row.current !== undefined && (
                      <div className="tabular-nums">
                        {current.name} {row.current.toFixed(2)}
                      </div>
                    )}
                    {compare && row.compare !== undefined && (
                      <div className="tabular-nums text-muted-foreground">
                        {compare.name} {row.compare.toFixed(2)}
                      </div>
                    )}
                  </TooltipBox>
                );
              }}
            />
            {compare && (
              <Line
                type="linear"
                dataKey="compare"
                stroke="var(--muted-foreground)"
                strokeWidth={1.5}
                strokeDasharray="4 3"
                dot={false}
                activeDot={false}
                connectNulls
                isAnimationActive={false}
              />
            )}
            <Line
              type="linear"
              dataKey="current"
              stroke="var(--primary)"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              connectNulls
              isAnimationActive={false}
              dot={(props: { cx?: number; cy?: number; payload?: { week: number } }) =>
                props.payload?.week === last.week && props.cx !== undefined && props.cy !== undefined ? (
                  <circle
                    key="end"
                    cx={props.cx}
                    cy={props.cy}
                    r={4}
                    fill="var(--primary)"
                    stroke="var(--card)"
                    strokeWidth={2}
                  />
                ) : (
                  <g key={`d${props.payload?.week}`} />
                )
              }
              activeDot={{ r: 4, fill: "var(--primary)", stroke: "var(--card)", strokeWidth: 2 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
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
