"use client";

import { ResponsiveContainer } from "recharts";

const HEIGHT = { lg: "var(--chart-lg)", md: "var(--chart-md)", sm: "var(--chart-sm)" } as const;

/**
 * The frame every chart is drawn in: a height from the chart tokens (or an exact one), the chart's plain-English
 * summary for screen readers, and recharts' container that fits the chart to the frame's width.
 */
export function ChartFrame({
  size = "md",
  height,
  label,
  children,
}: {
  size?: keyof typeof HEIGHT;
  /** An exact height (pixels, or a CSS height such as "100%" to fill a sized parent), for a chart whose height is a setting of its own. */
  height?: number | string;
  /** What the chart shows, read out in place of the drawing. */
  label: string;
  children: React.ReactElement;
}) {
  return (
    <div className="ui-chart" style={{ height: height ?? HEIGHT[size] }} role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}
