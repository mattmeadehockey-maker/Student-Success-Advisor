"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const AXIS_TICK = { fontSize: 11, fill: "var(--muted-foreground)" };
const AXIS_LINE = { stroke: "var(--border)" };

export interface CareerPoint {
  name: string;
  term: number | null;
  cumulative: number | null;
}

/** Each term's GPA and the cumulative GPA after it. A table of the same numbers is one click away. */
export function CareerGpaChart({ points, scaleMax }: { points: CareerPoint[]; scaleMax: number }) {
  const values = points.flatMap((p) => [p.term, p.cumulative]).filter((v): v is number => v !== null);
  const lo = Math.max(0, Math.floor((Math.min(...values) - 0.25) * 2) / 2);
  const hi = Math.max(scaleMax, Math.ceil(Math.max(...values) * 2) / 2);
  return (
    <div className="space-y-3">
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <li className="flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 bg-primary" aria-hidden /> Cumulative GPA
        </li>
        <li className="flex items-center gap-1.5">
          <span className="inline-block w-4 border-t-2 border-dashed border-muted-foreground" aria-hidden /> That
          semester&apos;s GPA
        </li>
      </ul>
      <div
        className="h-56"
        role="img"
        aria-label={`GPA by semester: ${points.map((p) => `${p.name} ${p.term?.toFixed(2) ?? "none"}, cumulative ${p.cumulative?.toFixed(2) ?? "none"}`).join("; ")}`}
      >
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
      </div>
    </div>
  );
}
