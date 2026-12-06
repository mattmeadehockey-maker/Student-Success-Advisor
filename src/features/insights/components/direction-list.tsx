import type { ClassDirection } from "@/features/insights/lib/direction";
import { CourseLink, GapBar, pct } from "./driver-parts";

const WORD = { improving: "Improving", slipping: "Slipping", steady: "Steady" } as const;

/** One line per class: older average, newer average, and a bar for the change in points. */
export function DirectionList({ rows }: { rows: ClassDirection[] }) {
  const max = Math.max(10, ...rows.map((r) => Math.abs(r.change)));
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.courseId} className="space-y-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <CourseLink courseId={r.courseId} code={r.code} color={r.color} />
            <span className="text-xs text-muted-foreground tabular-nums">
              {pct(r.first)} → {pct(r.second)} · {WORD[r.kind]}
            </span>
          </div>
          <GapBar
            value={r.change}
            max={max}
            label={`${r.code}: older scores averaged ${pct(r.first)}, newer scores ${pct(r.second)}`}
          />
        </li>
      ))}
    </ul>
  );
}
