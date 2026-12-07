import type { StripDay } from "@/features/planner/data/today";
import type { WeekLoad } from "@/features/planner/plan/load";
import { LoadLabel } from "./load-label";
import { cn } from "@/shared/lib/utils";

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-muted/60 px-2.5 py-1.5">
      <div className="label-caps">{label}</div>
      <div className="text-lg font-bold tabular-nums">{value}</div>
    </div>
  );
}

/** This week at a glance: how many things are due, the hours, the exams, and which day is heaviest. */
export function WeekSummary({
  days,
  load,
  todayYmd,
}: {
  days: StripDay[];
  load: WeekLoad | undefined;
  todayYmd: string;
}) {
  const upcoming = days.filter((d) => d.ymd >= todayYmd);
  const due = upcoming.reduce(
    (n, d) => n + d.items.filter((i) => i.kind === "due" && i.status !== "graded" && i.status !== "submitted").length,
    0,
  );
  const max = Math.max(1, ...days.map((d) => d.dueHours));
  const heaviest = days.reduce((best, d) => (d.dueHours > best.dueHours ? d : best), days[0]);
  return (
    <section aria-label="This week at a glance" className="rounded-md border bg-card p-3">
      <div className="grid grid-cols-3 gap-2">
        <Tile label="Due" value={String(due)} />
        <Tile label="Work" value={`${Math.round(load?.hours ?? 0)}h`} />
        <Tile label="Exams" value={String(load?.exams ?? 0)} />
      </div>
      <div className="mt-3 flex h-10 items-end gap-1.5" role="img" aria-label="Hours of work due each day">
        {days.map((d) => (
          <div
            key={d.ymd}
            className={cn("flex-1 rounded-sm", d.isToday ? "bg-primary" : "bg-primary/35")}
            style={{ height: `${Math.max((d.dueHours / max) * 100, 8)}%` }}
            title={`${d.label}: ${Math.round(d.dueHours * 10) / 10}h due`}
          />
        ))}
      </div>
      <div className="mt-1 flex gap-1.5 text-[10px] text-muted-foreground">
        {days.map((d) => (
          <span key={d.ymd} className="flex-1 text-center">
            {d.label.split(" ")[0].slice(0, 3)}
          </span>
        ))}
      </div>
      <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
        {heaviest.dueHours > 0
          ? `Heaviest day: ${heaviest.label}, ${Math.round(heaviest.dueHours)}h.`
          : "Nothing heavy this week."}
        <LoadLabel load={load} compact />
      </p>
    </section>
  );
}
