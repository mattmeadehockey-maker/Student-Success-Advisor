"use client";

/**
 * The drawing of a course's grade chart (see grade-chart.tsx, which frames it). In a file of its own so the charting
 * library downloads only when a chart is about to be shown.
 *
 * With axes, the background is banded by letter (each letter's zone between its cutoff and the next one up, labelled
 * on the right; the goal's zone and above tinted green), the y-axis has round ticks, dates fall on Mondays, and a
 * Today line separates what happened from the forecast.
 */

import { useSyncExternalStore } from "react";
import { Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { niceTicks, weekTicks } from "./chart-ticks";
import type { GradeChartProps } from "./grade-chart";

interface Row {
  t: number;
  percent?: number;
  plan?: number | null;
  pace?: number | null;
  tryIt?: number | null;
}

const DAY = 86_400_000;

/** A phone-width screen: the chart drops the axis title, thins the dates and shortens the line labels to stay legible. */
const NARROW = "(max-width: 639px)";
function useNarrow(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const m = window.matchMedia(NARROW);
      m.addEventListener("change", onChange);
      return () => m.removeEventListener("change", onChange);
    },
    () => window.matchMedia(NARROW).matches,
    () => false,
  );
}

export function GradePlot({
  points,
  color,
  targetPercent,
  targetLabel,
  timeZone,
  showAxes = false,
  forecast,
  zones,
  now,
}: Omit<GradeChartProps, "height">) {
  const narrow = useNarrow();
  const rows: Row[] = points.map((p) => ({ t: p.t, percent: p.percent }));
  const lastHistory = rows.length - 1;
  const lastPercent = points[lastHistory].percent;
  if (forecast) {
    rows[lastHistory] = { ...rows[lastHistory], plan: lastPercent, pace: lastPercent, tryIt: lastPercent };
    rows.push({
      t: Math.max(forecast.endT, points[lastHistory].t + DAY),
      plan: forecast.plan,
      pace: forecast.pace,
      tryIt: forecast.tryIt ?? null,
    });
  }
  const end = rows.length - 1;

  const values = [
    ...points.map((p) => p.percent),
    targetPercent,
    ...(forecast ? [forecast.plan, forecast.pace, forecast.tryIt].filter((v): v is number => v != null) : []),
  ];
  const y = niceTicks(Math.min(...values) - 1.5, Math.max(...values) + 1.5, 0, 110);
  const [lo, hi] = [y.lo, y.hi];
  const t0 = rows[0].t;
  const t1 = rows[end].t;
  const allTicks = weekTicks(t0, t1, timeZone);
  // About four dates fit across a phone.
  const xTicks = narrow ? allTicks.filter((_, i) => i % Math.ceil(allTicks.length / 4) === 0) : allTicks;
  const fmtDate = (t: number) =>
    new Intl.DateTimeFormat("en-US", { timeZone, month: "short", day: "numeric" }).format(new Date(t));

  // Letter zones inside the visible range, best first: [from, to) with the letter's name.
  const sortedZones = [...(zones ?? [])].sort((a, b) => b.minPercent - a.minPercent);
  const bands = showAxes
    ? sortedZones
        .map((z, i) => ({
          letter: z.letter,
          from: Math.max(lo, z.minPercent),
          to: Math.min(hi, i === 0 ? hi : sortedZones[i - 1].minPercent),
          atGoal: z.minPercent >= targetPercent - 1e-9,
          index: i,
        }))
        .filter((b) => b.to > b.from + 0.2)
    : [];

  /** Text drawn at the end of a forecast line (only the last point gets one). */
  const endLabel = (text: string, below: boolean) => {
    const render = ({ x, y, index }: { x?: number | string; y?: number | string; index?: number }) =>
      forecast && index === end && typeof x === "number" && typeof y === "number" ? (
        <text
          key={text}
          x={x - 8}
          y={below ? y + 15 : y - 8}
          textAnchor="end"
          fontSize={12}
          fontWeight={600}
          fill="var(--foreground)"
        >
          {text}
        </text>
      ) : (
        <g key={`${text}${index}`} />
      );
    return render;
  };

  const planLabel = forecast?.plan != null ? `Plan ${forecast.plan.toFixed(narrow ? 0 : 1)}%` : "";
  const paceLabel =
    forecast?.pace != null
      ? narrow
        ? `Pace ${forecast.pace.toFixed(0)}%`
        : `${forecast.pace.toFixed(1)}% at your pace`
      : "";
  const tryLabel =
    forecast?.tryIt != null ? `${narrow ? "Try" : "Your try"} ${forecast.tryIt.toFixed(narrow ? 0 : 1)}%` : "";
  const tryBelow = forecast?.tryIt != null && forecast?.pace != null && forecast.tryIt <= forecast.pace;
  const paceBelow = forecast?.plan != null && forecast?.pace != null && forecast.pace <= forecast.plan;

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart
        data={rows}
        margin={{
          top: 10,
          right: showAxes && bands.length > 0 ? (narrow ? 30 : 44) : 12,
          bottom: showAxes ? 4 : 2,
          left: showAxes ? (narrow ? 0 : 6) : 2,
        }}
      >
        <XAxis
          dataKey="t"
          type="number"
          scale="time"
          domain={[t0, t1]}
          hide={!showAxes}
          ticks={xTicks}
          tickFormatter={fmtDate}
          tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
          tickLine={false}
          axisLine={{ stroke: "var(--rule-strong)" }}
          interval="preserveStartEnd"
        />
        <YAxis
          domain={[lo, hi]}
          ticks={y.ticks}
          hide={!showAxes}
          width={showAxes ? (narrow ? 38 : 52) : 0}
          tickFormatter={(v: number) => `${v}%`}
          tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
          tickLine={false}
          axisLine={false}
          label={
            showAxes && !narrow
              ? {
                  value: "Course grade",
                  angle: -90,
                  position: "insideLeft",
                  fontSize: 12,
                  fill: "var(--muted-foreground)",
                  dy: 40,
                }
              : undefined
          }
        />
        {bands.map((b) => (
          <ReferenceArea
            key={b.letter}
            y1={b.from}
            y2={b.to}
            ifOverflow="hidden"
            fill={b.atGoal ? "var(--color-emerald-500)" : "var(--muted-foreground)"}
            fillOpacity={b.atGoal ? (b.index % 2 ? 0.07 : 0.11) : b.index % 2 ? 0.035 : 0.07}
            stroke="none"
            label={{
              value: b.letter,
              position: "right",
              fontSize: 12,
              fontWeight: 600,
              fill: b.atGoal ? "var(--color-emerald-700)" : "var(--muted-foreground)",
            }}
          />
        ))}
        {showAxes &&
          y.ticks.map((t) => (
            <ReferenceLine key={`g${t}`} y={t} stroke="var(--foreground)" strokeOpacity={0.05} ifOverflow="hidden" />
          ))}
        {!showAxes && forecast && (
          <ReferenceArea y1={targetPercent} y2={hi} fill="var(--primary)" fillOpacity={0.06} stroke="none" />
        )}
        <ReferenceLine
          y={targetPercent}
          stroke="var(--foreground)"
          strokeOpacity={0.55}
          strokeDasharray="4 3"
          strokeWidth={1}
          label={{
            value: `Goal ${targetLabel ?? `${targetPercent}%`}`,
            position: "insideTopLeft",
            fontSize: 12,
            fill: "var(--foreground)",
          }}
        />
        {showAxes && now !== undefined && now > t0 && now < t1 && (
          <ReferenceLine
            x={now}
            stroke="var(--foreground)"
            strokeOpacity={0.3}
            label={{ value: "Today", position: "insideTopRight", fontSize: 12, fill: "var(--muted-foreground)" }}
          />
        )}
        <Tooltip
          cursor={{ stroke: "var(--rule-strong)", strokeWidth: 1 }}
          isAnimationActive={false}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const p = payload[0].payload as Row;
            return (
              <div className="rounded-md border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-[var(--shadow-box)]">
                <div className="text-muted-foreground">{fmtDate(p.t)}</div>
                {p.percent !== undefined ? (
                  <div className="figure text-sm">Grade {p.percent.toFixed(1)}%</div>
                ) : (
                  <>
                    {p.plan != null && <div className="tabular-nums">Plan {p.plan.toFixed(1)}%</div>}
                    {p.pace != null && <div className="tabular-nums">At your pace {p.pace.toFixed(1)}%</div>}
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
            stroke={color}
            strokeOpacity={0.75}
            strokeWidth={2}
            strokeDasharray="3 4"
            dot={(props: { cx?: number; cy?: number; index?: number }) =>
              props.index === end && props.cx !== undefined && props.cy !== undefined ? (
                <circle key="pace-end" cx={props.cx} cy={props.cy} r={4.5} fill={color} />
              ) : (
                <g key={`p${props.index}`} />
              )
            }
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
            stroke="var(--foreground)"
            strokeOpacity={0.55}
            strokeWidth={1.5}
            strokeDasharray="6 4"
            dot={false}
            activeDot={false}
            connectNulls
            isAnimationActive={false}
            label={endLabel(planLabel, !paceBelow)}
          />
        )}
        {forecast && forecast.tryIt != null && (
          <Line
            type="linear"
            dataKey="tryIt"
            stroke="var(--primary)"
            strokeWidth={2.5}
            dot={(props: { cx?: number; cy?: number; index?: number }) =>
              props.index === end && props.cx !== undefined && props.cy !== undefined ? (
                <circle
                  key="try-end"
                  cx={props.cx}
                  cy={props.cy}
                  r={5}
                  fill="var(--primary)"
                  stroke="var(--card)"
                  strokeWidth={2}
                />
              ) : (
                <g key={`t${props.index}`} />
              )
            }
            activeDot={false}
            connectNulls
            isAnimationActive={false}
            label={endLabel(tryLabel, tryBelow)}
          />
        )}
        <Line
          type="monotone"
          dataKey="percent"
          stroke={color}
          strokeWidth={showAxes ? 2.5 : 2}
          strokeLinecap="round"
          strokeLinejoin="round"
          isAnimationActive={false}
          dot={(props: { cx?: number; cy?: number; index?: number }) =>
            props.cx === undefined || props.cy === undefined || (!showAxes && props.index !== lastHistory) ? (
              <g key={`d${props.index}`} />
            ) : props.index === lastHistory ? (
              <circle key="end" cx={props.cx} cy={props.cy} r={4.5} fill={color} stroke="var(--card)" strokeWidth={2} />
            ) : (
              <circle
                key={`d${props.index}`}
                cx={props.cx}
                cy={props.cy}
                r={2.75}
                fill="var(--card)"
                stroke={color}
                strokeWidth={1.5}
              />
            )
          }
          activeDot={{ r: 5, fill: color, stroke: "var(--card)", strokeWidth: 2 }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
