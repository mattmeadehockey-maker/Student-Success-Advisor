"use client";

import { useState } from "react";
import { InfoNote, InfoToggle } from "@/shared/components/info-button";
import { cn } from "@/shared/lib/utils";

export interface Metric {
  label: string;
  display: string;
  definition: string;
  /** Draws the figure in the warning color. */
  warn?: boolean;
}

/** Three plain figures in equal columns. Tapping an "i" opens its definition in a full-width note under the row. */
export function MetricFigures({ metrics }: { metrics: Metric[] }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div onKeyDown={(e) => e.key === "Escape" && setOpen(null)}>
      <div className="grid grid-cols-3 gap-4">
        {metrics.map((m, i) => (
          <div key={m.label} className="flex flex-col items-center gap-1.5 text-center">
            <span
              className={cn("figure text-3xl tabular-nums md:text-4xl", m.warn && "text-amber-700 dark:text-amber-400")}
            >
              {m.display}
            </span>
            <span className="flex items-center gap-1">
              <span className="label-caps">{m.label}</span>
              <InfoToggle
                label={`About ${m.label.toLowerCase()}`}
                open={open === i}
                onToggle={() => setOpen(open === i ? null : i)}
                controls="metric-note"
              />
            </span>
          </div>
        ))}
      </div>
      {open !== null && (
        <InfoNote id="metric-note" className="mt-4 text-center">
          {metrics[open].definition}
        </InfoNote>
      )}
    </div>
  );
}
