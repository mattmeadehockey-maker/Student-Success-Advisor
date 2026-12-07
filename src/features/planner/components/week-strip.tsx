import Link from "next/link";
import type { StripDay } from "@/features/planner/data/today";
import { formatMinutes } from "@/shared/lib/format";
import { cn } from "@/shared/lib/utils";
import { courseHref } from "@/features/planner/data/personal";

/** The Monday to Sunday strip. Each day scrolls on its own, so every assignment on it can be reached. */
export function WeekStrip({ days }: { days: StripDay[] }) {
  return (
    <div className="grid grid-cols-4 gap-2 lg:grid-cols-7">
      {days.map((d) => (
        <section
          key={d.ymd}
          aria-label={d.label}
          className={cn(
            "flex h-44 min-w-0 flex-col rounded-md border p-1.5",
            d.isToday && "border-primary/50 bg-primary/[0.04]",
          )}
        >
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-bold">{d.label}</span>
            {d.items.length > 0 && (
              <span className="rounded-full bg-muted px-1.5 text-[11px] tabular-nums text-muted-foreground">
                {d.items.length}
              </span>
            )}
          </div>
          <p
            className={cn(
              "mb-1 truncate text-[11px] text-muted-foreground",
              d.overCap && "font-medium text-amber-700 dark:text-amber-400",
            )}
            title="Hours of work due that day, and study time planned"
          >
            {d.dueHours > 0 ? `${Math.round(d.dueHours * 10) / 10}h due` : "Nothing due"}
            {d.plannedMinutes > 0 && ` · ${formatMinutes(d.plannedMinutes)} planned${d.overCap ? " (over cap)" : ""}`}
          </p>
          <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5" tabIndex={d.items.length > 2 ? 0 : undefined}>
            {d.items.map((i) => (
              <li key={i.id}>
                <Link
                  href={courseHref(i.course) ?? "/planner/calendar"}
                  className="block rounded-sm border-l-[3px] bg-muted/50 px-1.5 py-0.5 text-xs hover:bg-muted"
                  style={{ borderLeftColor: i.course.color }}
                  title={`${i.course.code}: ${i.title}${i.time ? ` · ${i.time}` : ""}`}
                >
                  <span className={cn("line-clamp-2 font-medium", i.kind === "key-date" && "italic")}>{i.title}</span>
                  <span className="block truncate text-muted-foreground">
                    {i.course.code}
                    {i.time ? ` · ${i.time}` : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
