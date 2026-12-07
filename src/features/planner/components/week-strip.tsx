import Link from "next/link";
import type { StripDay } from "@/features/planner/data/today";
import { formatMinutes } from "@/shared/lib/format";
import { cn } from "@/shared/lib/utils";

/** Items shown per day before "+N more", so the strip keeps a fixed height. */
const MAX_ITEMS = 2;

export function WeekStrip({ days }: { days: StripDay[] }) {
  return (
    <div className="grid grid-cols-4 gap-2 lg:grid-cols-7">
      {days.map((d) => (
        <div
          key={d.ymd}
          className={cn(
            "h-28 overflow-hidden rounded-sm border p-1.5",
            d.isToday && "border-primary/50 bg-primary/[0.04]",
          )}
        >
          <div className="mb-1 flex items-baseline justify-between">
            <span className="font-serif text-[13px] font-semibold">{d.label}</span>
            {d.items.length > 0 && <span className="text-xs text-muted-foreground">{d.items.length}</span>}
          </div>
          {d.dueHours > 0 && (
            <p className="mb-1 truncate text-xs text-muted-foreground">{Math.round(d.dueHours)}h due</p>
          )}
          {d.plannedMinutes > 0 && (
            <p
              className={cn(
                "mb-1 truncate text-xs",
                d.overCap ? "font-medium text-amber-700 dark:text-amber-400" : "text-muted-foreground",
              )}
            >
              {formatMinutes(d.plannedMinutes)}
              {d.overCap ? " · over cap" : " planned"}
            </p>
          )}
          <ul className="space-y-1">
            {d.items.slice(0, MAX_ITEMS).map((i) => (
              <li key={i.id}>
                <Link
                  href={`/courses/${i.course.id}`}
                  className="block rounded-sm border-l-[3px] bg-muted/50 px-1.5 py-0.5 text-xs hover:bg-muted"
                  style={{ borderLeftColor: i.course.color }}
                  title={`${i.course.code}: ${i.title}${i.time ? ` · ${i.time}` : ""}`}
                >
                  <span className={cn("block truncate font-medium", i.kind === "key-date" && "italic")}>{i.title}</span>
                  <span className="block truncate text-muted-foreground">
                    {i.course.code}
                    {i.time ? ` · ${i.time}` : ""}
                  </span>
                </Link>
              </li>
            ))}
            {d.items.length > MAX_ITEMS && (
              <li
                className="px-1 text-xs text-muted-foreground"
                title={d.items
                  .slice(MAX_ITEMS)
                  .map((i) => `${i.course.code}: ${i.title}`)
                  .join(", ")}
              >
                +{d.items.length - MAX_ITEMS} more
              </li>
            )}
          </ul>
        </div>
      ))}
    </div>
  );
}
