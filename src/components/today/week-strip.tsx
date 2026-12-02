import Link from "next/link";
import type { StripDay } from "@/lib/data/today";
import { formatMinutes } from "@/lib/format";
import { cn } from "@/lib/utils";

export function WeekStrip({ days }: { days: StripDay[] }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
      {days.map((d) => (
        <div key={d.ymd} className={cn("min-h-28 rounded-lg border p-2.5", d.isToday && "border-primary/40 bg-primary/5")}>
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-xs font-semibold">{d.label}</span>
            {d.items.length > 0 && <span className="text-xs text-muted-foreground">{d.items.length}</span>}
          </div>
          {d.plannedMinutes > 0 && (
            <p className={cn("mb-1.5 text-xs", d.overCap ? "font-medium text-amber-700 dark:text-amber-400" : "text-muted-foreground")}>
              {formatMinutes(d.plannedMinutes)} planned{d.overCap ? " · over cap" : ""}
            </p>
          )}
          <ul className="space-y-1.5">
            {d.items.map((i) => (
              <li key={i.id}>
                <Link
                  href={`/courses/${i.course.id}`}
                  className="block rounded-md border-l-[3px] bg-muted/40 px-2 py-1 text-xs hover:bg-muted"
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
          </ul>
        </div>
      ))}
    </div>
  );
}
