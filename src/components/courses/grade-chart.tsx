"use client";

/**
 * Current grade over time for one course. Single series (no legend; the card
 * title names it), 2px line in the course color, end dot with a surface ring,
 * solid hairline at the target, crosshair + tooltip on hover.
 * Labels use text tokens, never the series color.
 */

import { Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ChartPoint } from "@/lib/data/courses";

interface Props {
  points: ChartPoint[];
  color: string;
  targetPercent: number;
  timeZone: string;
  height?: number;
  showAxes?: boolean;
}

export function GradeChart({ points, color, targetPercent, timeZone, height = 96, showAxes = false }: Props) {
  if (points.length < 2) {
    return (
      <div className="flex items-center text-xs text-muted-foreground" style={{ height }}>
        Not enough graded work for a trend yet.
      </div>
    );
  }

  const values = points.map((p) => p.percent);
  const lo = Math.floor(Math.min(...values, targetPercent) - 3);
  const hi = Math.ceil(Math.max(...values, targetPercent) + 3);
  const fmtDate = (t: number) =>
    new Intl.DateTimeFormat("en-US", { timeZone, month: "short", day: "numeric" }).format(new Date(t));
  const last = points.length - 1;

  return (
    <div style={{ height }} role="img" aria-label={`Grade trend from ${values[0].toFixed(1)}% to ${values[last].toFixed(1)}%, target ${targetPercent}%`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: showAxes ? 12 : 8, bottom: showAxes ? 4 : 2, left: showAxes ? 0 : 2 }}>
          <XAxis
            dataKey="t"
            type="number"
            scale="time"
            domain={["dataMin", "dataMax"]}
            hide={!showAxes}
            tickFormatter={fmtDate}
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            tickLine={false}
            axisLine={{ stroke: "var(--border)" }}
            minTickGap={40}
          />
          <YAxis
            domain={[Math.max(0, lo), Math.min(110, hi)]}
            hide={!showAxes}
            width={36}
            tickFormatter={(v: number) => `${v}%`}
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            tickLine={false}
            axisLine={false}
          />
          <ReferenceLine
            y={targetPercent}
            stroke="var(--muted-foreground)"
            strokeOpacity={0.6}
            strokeWidth={1}
            label={{
              value: `Target ${targetPercent}%`,
              position: "insideTopLeft",
              fontSize: 10,
              fill: "var(--muted-foreground)",
            }}
          />
          <Tooltip
            cursor={{ stroke: "var(--border)", strokeWidth: 1 }}
            isAnimationActive={false}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as ChartPoint;
              return (
                <div className="rounded-md border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-sm">
                  <div className="text-muted-foreground">{fmtDate(p.t)}</div>
                  <div className="font-medium tabular-nums">{p.percent.toFixed(1)}%</div>
                </div>
              );
            }}
          />
          <Line
            type="linear"
            dataKey="percent"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            isAnimationActive={false}
            dot={(props: { cx?: number; cy?: number; index?: number }) =>
              props.index === last && props.cx !== undefined && props.cy !== undefined ? (
                <circle key="end" cx={props.cx} cy={props.cy} r={4} fill={color} stroke="var(--card)" strokeWidth={2} />
              ) : (
                <g key={`d${props.index}`} />
              )
            }
            activeDot={{ r: 4, fill: color, stroke: "var(--card)", strokeWidth: 2 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
