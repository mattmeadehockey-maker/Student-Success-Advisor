"use client";

import dynamic from "next/dynamic";
import { ChartFrame, ChartSkeleton } from "@/shared/components/chart-frame";

/** The drawing, downloaded when the chart comes on screen. */
const CareerGpaPlot = dynamic(() => import("./career-plot").then((m) => m.CareerGpaPlot), { loading: ChartSkeleton });

export interface CareerPoint {
  name: string;
  term: number | null;
  cumulative: number | null;
}

/** Each term's GPA and the cumulative GPA after it. A table of the same numbers is one click away. */
export function CareerGpaChart({ points, scaleMax }: { points: CareerPoint[]; scaleMax: number }) {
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
      <ChartFrame
        size="md"
        label={`GPA by semester: ${points.map((p) => `${p.name} ${p.term?.toFixed(2) ?? "none"}, cumulative ${p.cumulative?.toFixed(2) ?? "none"}`).join("; ")}`}
      >
        <CareerGpaPlot points={points} scaleMax={scaleMax} />
      </ChartFrame>
    </div>
  );
}
