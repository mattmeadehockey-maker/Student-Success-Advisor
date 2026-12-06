"use client";

/**
 * The drawings of the three Trends charts (see trajectory-charts.tsx, which frames them with their legends, pickers
 * and number tables). In a file of their own so the charting library downloads only when a chart is about to be shown.
 */

import { useRouter } from "next/navigation";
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
import { cn } from "@/shared/lib/utils";
import type { JournalEntryView } from "@/features/journal/lib/journal-view";
import { weekStartLabel, type ArcWeek, type RunningLine } from "@/features/insights/lib/trajectory";
import type { GpaLine } from "./trajectory-charts";

const AXIS_TICK = { fontSize: 11, fill: "var(--muted-foreground)" };
const AXIS_LINE = { stroke: "var(--border)" };
const MARKER_LINE = { stroke: "var(--muted-foreground)", strokeOpacity: 0.6, strokeDasharray: "3 3" } as const;

function TooltipBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-sm border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-sm">{children}</div>
  );
}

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

export function RunningGradePlot({
  shownRows,
  top,
  groups,
  lastMarker,
  fmtDate,
  faded,
  lo,
  hi,
  ticks,
  drawn,
  ends,
  nudge,
  selectedId,
  hoverId,
  onHover: setHoverId,
  onToggle: toggle,
  onOpenEntries: setOpen,
}: {
  shownRows: Record<string, number>[];
  /** Room above the plot for the journal markers. */
  top: number;
  groups: { day: string; at: number; entries: JournalEntryView[] }[];
  lastMarker: number;
  fmtDate: (t: number) => string;
  /** Whether a course's line is dimmed because another one is picked. */
  faded: (courseId: string) => boolean;
  lo: number;
  hi: number;
  ticks: number[];
  drawn: RunningLine[];
  ends: { id: string; t: number; value: number }[];
  nudge: Map<string, number>;
  selectedId: string | null;
  hoverId: string | null;
  onHover: (courseId: string | null) => void;
  onToggle: (courseId: string) => void;
  onOpenEntries: (entries: JournalEntryView[]) => void;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={shownRows} margin={{ top, right: 64, bottom: 4, left: 0 }}>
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
  );
}

export function SemesterArcPlot({
  weeks,
  top,
  markers,
  onOpenEntries: setOpen,
}: {
  weeks: ArcWeek[];
  /** Room above the plot for the journal markers. */
  top: number;
  markers: { week: number; entries: JournalEntryView[] }[];
  onOpenEntries: (entries: JournalEntryView[]) => void;
}) {
  const router = useRouter();
  const busy = weeks.filter((w) => w.busy);
  const fmtWeek = weekStartLabel;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={weeks} margin={{ top, right: 8, bottom: 4, left: 0 }} barCategoryGap="20%">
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
  );
}

export function GpaTrajectoryPlot({
  rows,
  lo,
  hi,
  current,
  compare,
  last,
}: {
  rows: { week: number; current?: number; compare?: number }[];
  lo: number;
  hi: number;
  current: GpaLine;
  compare: GpaLine | null;
  last: { week: number; gpa: number };
}) {
  return (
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
  );
}
