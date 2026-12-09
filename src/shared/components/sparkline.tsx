import type { ChartPoint } from "@/shared/data/courses";

/**
 * A tiny grade-over-time line for cards: no axes, no labels, drawn on the server as plain SVG so a page of cards
 * needs no chart code. The last point gets a dot. Fewer than two points draws nothing.
 */
export function Sparkline({
  points,
  color,
  width = 96,
  height = 32,
  label,
}: {
  points: ChartPoint[];
  color: string;
  width?: number;
  height?: number;
  /** Read out in place of the drawing. */
  label: string;
}) {
  if (points.length < 2) return null;
  const values = points.map((p) => p.percent);
  const lo = Math.min(...values) - 1;
  const hi = Math.max(...values) + 1;
  const t0 = points[0].t;
  const span = Math.max(1, points[points.length - 1].t - t0);
  const pad = 3;
  const xy = points.map((p) => [
    pad + ((p.t - t0) / span) * (width - pad * 2),
    pad + (1 - (p.percent - lo) / (hi - lo)) * (height - pad * 2),
  ]);
  const [lx, ly] = xy[xy.length - 1];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
      <polyline
        points={xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")}
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle cx={lx} cy={ly} r={3} fill={color} />
    </svg>
  );
}
