"use client";

/** The drawing of the career GPA chart (see career-chart.tsx, which frames it), loaded when it comes on screen. */

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { CareerPoint } from "./career-chart";

const AXIS_TICK = { fontSize: 11, fill: "var(--muted-foreground)" };
const AXIS_LINE = { stroke: "var(--border)" };

export function CareerGpaPlot({ points, scaleMax }: { points: CareerPoint[]; scaleMax: number }) {
  const values = points.flatMap((p) => [p.term, p.cumulative]).filter((v): v is number => v !== null);
  const lo = Math.max(0, Math.floor((Math.min(...values) - 0.25) * 2) / 2);
  const hi = Math.max(scaleMax, Math.ceil(Math.max(...values) * 2) / 2);
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={points} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
        <CartesianGrid stroke="var(--border)" strokeOpacity={0.6} vertical={false} />
        <XAxis dataKey="name" tick={AXIS_TICK} tickLine={false} axisLine={AXIS_LINE} interval="preserveStartEnd" />
        <YAxis domain={[lo, hi]} tick={AXIS_TICK} tickLine={false} axisLine={AXIS_LINE} width={32} />
        <Tooltip
          content={({ active, payload, label }) =>
            active && payload?.length ? (
              <div className="rounded-sm border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-sm">
                <p className="font-bold">{label}</p>
                {payload.map((p) => (
                  <p key={String(p.dataKey)}>
                    {p.dataKey === "cumulative" ? "Cumulative" : "Semester"}:{" "}
                    {typeof p.value === "number" ? p.value.toFixed(2) : "—"}
                  </p>
                ))}
              </div>
            ) : null
          }
        />
        <Line
          type="monotone"
          dataKey="term"
          stroke="var(--muted-foreground)"
          strokeWidth={1.5}
          strokeDasharray="4 3"
          dot={{ r: 3, strokeWidth: 2, stroke: "var(--card)", fill: "var(--muted-foreground)" }}
          connectNulls
          isAnimationActive={false}
        />
        <Line
          type="monotone"
          dataKey="cumulative"
          stroke="var(--primary)"
          strokeWidth={2}
          dot={{ r: 3.5, strokeWidth: 2, stroke: "var(--card)", fill: "var(--primary)" }}
          connectNulls
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
