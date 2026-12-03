import { CourseDot } from "@/components/course-chip";
import type { GradeChange } from "@/lib/data/today";

function signed(n: number): string {
  const r = Math.round(n * 10) / 10;
  if (r === 0) return "±0.0";
  return `${r > 0 ? "+" : "−"}${Math.abs(r).toFixed(1)}`;
}

/** How each course's grade moved with its most recent grade, as one line. */
export function ChangeStrip({ changes }: { changes: GradeChange[] }) {
  if (changes.length === 0) return null;
  return (
    <p className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
      <span className="label-caps">Since last grade</span>
      {changes.map((c) => (
        <span
          key={c.course.id}
          className="inline-flex items-baseline gap-1.5 tabular-nums"
          title={c.latest ? `After ${c.latest}` : undefined}
        >
          <CourseDot color={c.course.color} className="self-center" />
          {c.course.code}
          <span className="figure text-[13px] text-foreground">{signed(c.delta)}</span>
        </span>
      ))}
    </p>
  );
}
