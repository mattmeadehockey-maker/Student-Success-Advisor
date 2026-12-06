"use client";

import { useEffect, useRef, useState } from "react";

const HEIGHT = { lg: "var(--chart-lg)", md: "var(--chart-md)", sm: "var(--chart-sm)" } as const;

/** Start drawing a chart a little before it scrolls into view, so it is ready when it arrives. */
const AHEAD = "200px";

/** The grey block a chart shows until it is drawn: the chart's own size, so nothing jumps when it appears. */
export function ChartSkeleton() {
  return <div className="size-full animate-pulse rounded-sm bg-muted" data-slot="chart-skeleton" aria-hidden />;
}

/**
 * The frame every chart is drawn in: a height from the chart tokens (or an exact one) and the chart's plain-English
 * summary for screen readers. The drawing itself (a lazily loaded plot, see the *-plot.tsx files) is only rendered
 * once the frame is on screen or about to be; until then, and while the chart code downloads, a skeleton holds its
 * place. The summary is there from the first paint, so the chart reads the same before it is drawn.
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
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [onScreen, setOnScreen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || onScreen) return;
    const watcher = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setOnScreen(true);
          watcher.disconnect();
        }
      },
      { rootMargin: AHEAD },
    );
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [onScreen]);

  return (
    <div
      ref={ref}
      className="ui-chart"
      style={{ height: height ?? HEIGHT[size] }}
      role="img"
      aria-label={label}
      aria-busy={!onScreen}
    >
      {onScreen ? children : <ChartSkeleton />}
    </div>
  );
}
