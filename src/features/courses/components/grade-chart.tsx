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

import dynamic from "next/dynamic";
import { ChartFrame, ChartSkeleton } from "@/shared/components/chart-frame";
import type { ChartPoint } from "@/shared/data/courses";

/** The drawing, downloaded when the chart comes on screen. */
const GradePlot = dynamic(() => import("./grade-plot").then((m) => m.GradePlot), { loading: ChartSkeleton });

export interface Forecast {
  /** End of term (ms since epoch): the last remaining due date. */
  endT: number;
  /** Final grade if the plan's scores are earned; null when no plan reaches the target. */
  plan: number | null;
  /** Final grade at the student's usual averages; null with no graded work. */
  pace: number | null;
  /** Final grade with the scores the student is trying on the sliders; null until they move one. */
  tryIt?: number | null;
}

export interface GradeChartProps {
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
  /** The course's letter cutoffs: with axes, the background is banded by letter. */
  zones?: readonly { letter: string; minPercent: number }[];
  /** Today (ms since epoch): with axes, a Today line. */
  now?: number;
}

export function GradeChart({
  points,
  color,
  targetPercent,
  targetLabel,
  timeZone,
  height = 96,
  showAxes = false,
  forecast,
  zones,
  now,
}: GradeChartProps) {
  if (points.length < 2 && !(forecast && points.length === 1)) {
    return (
      <div className="flex items-center text-xs text-muted-foreground" style={{ height }}>
        Not enough graded work for a trend yet.
      </div>
    );
  }
  const lastPercent = points[points.length - 1].percent;

  return (
    <ChartFrame
      height={height}
      label={`Grade trend from ${points[0].percent.toFixed(1)}% to ${lastPercent.toFixed(1)}%, target ${targetLabel ?? `${targetPercent}%`}${
        forecast?.pace != null ? `, ${forecast.pace.toFixed(1)}% at your usual pace` : ""
      }`}
    >
      <GradePlot
        points={points}
        color={color}
        targetPercent={targetPercent}
        targetLabel={targetLabel}
        timeZone={timeZone}
        showAxes={showAxes}
        forecast={forecast}
        zones={zones}
        now={now}
      />
    </ChartFrame>
  );
}
