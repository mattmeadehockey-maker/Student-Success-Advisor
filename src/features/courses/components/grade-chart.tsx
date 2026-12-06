"use client";

/**
 * Current grade over time for one course.
 *
 * History is a solid 2px line in the course color with an end dot (surface
 * ring). With `forecast`, two lines continue from today to the end of term:
 * a dashed "plan" (what the target takes) and a lighter dotted "pace" (what
 * keeping your usual averages gives), each labelled at its end, with the
 * target band shaded. Gridlines are hairlines; labels use text tokens, never
 * the series color.
 */

import { Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ChartPoint } from "@/shared/data/courses";

export interface Forecast {
  /** End of term (ms since epoch): the last remaining due date. */
  endT: number;
  /** Final grade if the plan's scores are earned; null when no plan reaches the target. */
  plan: number | null;
  /** Final grade at the student's usual averages; null with no graded work. */
  pace: number | null;
}

interface Props {
  points: ChartPoint[];
  color: string;
  targetPercent: number;
  /** What to call the target ('A', 'Pass'); defaults to its percent. */
  targetLabel?: string;
  timeZone: string;
  /** Pixels, or a CSS height such as "100%" to fill a sized parent. */
  height?: number | string;
  showAxes?: boolean;
  forecast?: Forecast;
}

interface Row {
  t: number;
  percent?: number;
  plan?: number | null;
  pace?: number | null;
}

const DAY = 86_400_000;

export function GradeChart({
  points,
  color,
  targetPercent,
  targetLabel,
  timeZone,
  height = 96,
  showAxes = false,
  forecast,
}: Props) {
  if (points.length < 2 && !(forecast && points.length === 1)) {
    return (
      <div className="flex items-center text-xs text-muted-foreground" style={{ height }}>
        Not enough graded work for a trend yet.
      </div>
    );
  }

  const rows: Row[] = points.map((p) => ({ t: p.t, percent: p.percent }));
  const lastHistory = rows.length - 1;
  const lastPercent = points[lastHistory].percent;
  if (forecast) {
    rows[lastHistory] = { ...rows[lastHistory], plan: lastPercent, pace: lastPercent };
    rows.push({ t: Math.max(forecast.endT, points[lastHistory].t + DAY), plan: forecast.plan, pace: forecast.pace });
  }
  const end = rows.length - 1;

  const values = [
    ...points.map((p) => p.percent),
    targetPercent,
    ...(forecast ? [forecast.plan, forecast.pace].filter((v): v is number => v !== null) : []),
  ];
  const lo = Math.max(0, Math.floor(Math.min(...values) - 3));
  const hi = Math.min(110, Math.ceil(Math.max(...values) + 3));
  const fmtDate = (t: number) =>
    new Intl.DateTimeFormat("en-US", { timeZone, month: "short", day: "numeric" }).format(new Date(t));

  /** Text drawn at the end of a forecast line (only the last point gets one). */
  const endLabel = (text: string, below: boolean) => {
    const render = ({ x, y, index }: { x?: number | string; y?: number | string; index?: number }) =>
      forecast && index === end && typeof x === "number" && typeof y === "number" ? (
        <text
          key={text}
          x={x - 6}
          y={below ? y + 14 : y - 7}
          textAnchor="end"
          fontSize={10}
          fill="var(--muted-foreground)"
        >
          {text}
        </text>
      ) : (
        <g key={`${text}${index}`} />
      );
    return render;
  };

  const planLabel = forecast?.plan != null ? `Plan ${forecast.plan.toFixed(0)}%` : "";
  const paceLabel = forecast?.pace != null ? `Pace ${forecast.pace.toFixed(0)}%` : "";
  const paceBelow = forecast?.plan == null || forecast?.pace == null || forecast.pace <= forecast.plan;

  return (
    <div
      style={{ height }}
      role="img"
      aria-label={`Grade trend from ${points[0].percent.toFixed(1)}% to ${lastPercent.toFixed(1)}%, target ${targetLabel ?? `${targetPercent}%`}${
        forecast?.pace != null ? `, ${forecast.pace.toFixed(1)}% at your usual pace` : ""
      }`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={rows}
          margin={{ top: 8, right: showAxes ? 12 : 8, bottom: showAxes ? 4 : 2, left: showAxes ? 0 : 2 }}
        >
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
            domain={[lo, hi]}
            hide={!showAxes}
            width={36}
            tickFormatter={(v: number) => `${v}%`}
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            tickLine={false}
            axisLine={false}
          />
          {forecast && (
            <ReferenceArea y1={targetPercent} y2={hi} fill="var(--primary)" fillOpacity={0.06} stroke="none" />
          )}
          <ReferenceLine
            y={targetPercent}
            stroke="var(--muted-foreground)"
            strokeOpacity={0.8}
            strokeDasharray="4 3"
            strokeWidth={1}
            label={{
              value: `Target ${targetLabel ?? `${targetPercent}%`}`,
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
              const p = payload[0].payload as Row;
              return (
                <div className="rounded-sm border bg-popover px-2 py-1 text-xs text-popover-foreground">
                  <div className="text-muted-foreground">{fmtDate(p.t)}</div>
                  {p.percent !== undefined ? (
                    <div className="figure text-sm">{p.percent.toFixed(1)}%</div>
                  ) : (
                    <>
                      {p.plan != null && <div className="tabular-nums">Plan {p.plan.toFixed(1)}%</div>}
                      {p.pace != null && <div className="tabular-nums">Pace {p.pace.toFixed(1)}%</div>}
                    </>
                  )}
                </div>
              );
            }}
          />
          {forecast && forecast.pace !== null && (
            <Line
              type="linear"
              dataKey="pace"
              stroke="var(--muted-foreground)"
              strokeWidth={1.5}
              strokeDasharray="2 3"
              dot={false}
              activeDot={false}
              connectNulls
              isAnimationActive={false}
              label={endLabel(paceLabel, paceBelow)}
            />
          )}
          {forecast && forecast.plan !== null && (
            <Line
              type="linear"
              dataKey="plan"
              stroke={color}
              strokeWidth={2}
              strokeDasharray="5 4"
              dot={false}
              activeDot={false}
              connectNulls
              isAnimationActive={false}
              label={endLabel(planLabel, false)}
            />
          )}
          <Line
            type="linear"
            dataKey="percent"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            isAnimationActive={false}
            dot={(props: { cx?: number; cy?: number; index?: number }) =>
              props.index === lastHistory && props.cx !== undefined && props.cy !== undefined ? (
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
