import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { CourseDot } from "@/shared/components/course-chip";
import { ScrollArea } from "@/shared/ui/scroll-area";
import { RemoveEventButton } from "./add-event";
import { courseHref } from "@/features/planner/data/personal";
import type { TimelineItem, TimelineView } from "@/features/planner/data/timeline";
import { addDays, addMonths, formatDay, monthGrid, monthOf, startOfWeek } from "@/shared/lib/dates";
import { cn } from "@/shared/lib/utils";

/** Items shown per calendar day before the rest fold into "+N more". */
const MAX_DAY_ITEMS = 2;

export function MonthNav({ month, today }: { month: string; today: string }) {
  const monthLabel = formatDay(`${month}-01`, {
    month: "long",
    year: "numeric",
  });
  return (
    <div className="flex items-center gap-1">
      <Link
        href={`/calendar?view=month&month=${addMonths(month, -1)}`}
        className="rounded-md p-1 hover:bg-muted"
        aria-label="Previous month"
      >
        <ChevronLeft className="size-4" />
      </Link>
      <h2 className="min-w-36 text-center text-sm font-semibold">{monthLabel}</h2>
      <Link
        href={`/calendar?view=month&month=${addMonths(month, 1)}`}
        className="rounded-md p-1 hover:bg-muted"
        aria-label="Next month"
      >
        <ChevronRight className="size-4" />
      </Link>
      {month !== monthOf(today) && (
        <Link href="/calendar?view=month" className="ml-1 text-xs text-muted-foreground hover:text-foreground">
          This month
        </Link>
      )}
    </div>
  );
}

export function Legend({ view }: { view: TimelineView }) {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground" aria-label="Courses">
      {view.courses.map((c) => (
        <li key={c.id} className="flex items-center gap-1.5">
          <CourseDot color={c.color} />
          {c.code}
        </li>
      ))}
    </ul>
  );
}

function itemTooltip(item: TimelineItem): string {
  return `${item.course.code}: ${item.title}${item.time ? ` · ${item.time}` : ""}${item.status ? ` · ${item.status}` : ""}`;
}

function ItemChip({ item, today }: { item: TimelineItem; today: string }) {
  const past = item.ymd < today;
  const done = item.status === "graded" || item.status === "submitted";
  return (
    <Link
      href={courseHref(item.course) ?? "/calendar"}
      className={cn(
        "block shrink-0 truncate rounded-sm border-l-[3px] bg-muted/40 px-1.5 text-xs leading-[18px] hover:bg-muted",
        (past || done) && "opacity-75",
        item.isExam && "font-semibold",
        item.kind === "key-date" && "italic",
      )}
      style={{ borderLeftColor: item.course.color }}
      title={itemTooltip(item)}
    >
      {item.title}
    </Link>
  );
}

// ---------------------------------------------------------------------------

export function CalendarView({ view, month }: { view: TimelineView; month: string }) {
  const weeks = monthGrid(month);
  const byDay = new Map<string, TimelineItem[]>();
  for (const i of view.items) {
    if (!byDay.has(i.ymd)) byDay.set(i.ymd, []);
    byDay.get(i.ymd)!.push(i);
  }
  const monthLabel = formatDay(`${month}-01`, {
    month: "long",
    year: "numeric",
  });

  return (
    <section
      aria-label={`Calendar for ${monthLabel}`}
      className="flex flex-1 flex-col overflow-hidden rounded-md border"
    >
      <div className="grid shrink-0 grid-cols-7 border-b bg-muted text-xs font-bold text-muted-foreground">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="px-2 py-1">
            {d}
          </div>
        ))}
      </div>
      <div
        className="grid flex-1 max-md:[grid-template-rows:none] max-md:auto-rows-[3.75rem]"
        style={{ gridTemplateRows: `repeat(${weeks.length}, minmax(5.5rem, auto))` }}
      >
        {weeks.map((week) => {
          return (
            <div key={week[0]} className="grid grid-cols-7 border-b last:border-b-0">
              {week.map((day) => {
                const items = byDay.get(day) ?? [];
                const inMonth = monthOf(day) === month;
                const isToday = day === view.today;
                const shown = items.length > MAX_DAY_ITEMS ? items.slice(0, MAX_DAY_ITEMS - 1) : items;
                const hidden = items.slice(shown.length);
                return (
                  <div
                    key={day}
                    className={cn(
                      "flex flex-col gap-0.5 overflow-hidden border-r p-1 last:border-r-0",
                      !inMonth && "bg-muted/30",
                    )}
                  >
                    <div
                      className={cn(
                        "flex size-[18px] shrink-0 items-center justify-center text-xs tabular-nums",
                        inMonth ? "text-foreground" : "text-muted-foreground",
                        isToday && "rounded-full bg-primary font-semibold text-primary-foreground",
                      )}
                    >
                      {Number(day.slice(8))}
                    </div>
                    {items.length > 0 && (
                      <div className="flex flex-wrap gap-0.5 md:hidden" aria-hidden>
                        {items.slice(0, 4).map((i) => (
                          <span
                            key={i.id}
                            className="size-2 rounded-full"
                            style={{ backgroundColor: i.course.color }}
                          />
                        ))}
                      </div>
                    )}
                    {shown.map((i) => (
                      <div key={i.id} className="max-md:hidden">
                        <ItemChip item={i} today={view.today} />
                      </div>
                    ))}
                    {hidden.length > 0 && (
                      <span
                        className="shrink-0 truncate px-1.5 text-xs leading-[18px] text-muted-foreground max-md:hidden"
                        title={hidden.map(itemTooltip).join("\n")}
                      >
                        +{hidden.length} more
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      <MonthAgenda
        days={[...byDay.entries()].filter(([d]) => monthOf(d) === month).sort(([a], [b]) => (a < b ? -1 : 1))}
        today={view.today}
      />
    </section>
  );
}

/** Phones: the cells are too narrow for titles, so the month's items are listed in full under the grid. */
function MonthAgenda({ days, today }: { days: [string, TimelineItem[]][]; today: string }) {
  if (days.length === 0)
    return <p className="border-t p-3 text-sm text-muted-foreground md:hidden">Nothing this month.</p>;
  return (
    <ul className="divide-y border-t md:hidden" aria-label="This month in a list">
      {days.map(([day, items]) => (
        <li key={day} className={cn("px-3 py-2", day < today && "opacity-75")}>
          <div className="text-sm font-semibold tabular-nums">
            {formatDay(day, { weekday: "short", month: "short", day: "numeric" })}
            {day === today && <span className="ml-2 text-xs font-normal text-primary">Today</span>}
          </div>
          <ul className="mt-1 space-y-1">
            {items.map((i) => (
              <li key={i.id} className="flex items-start gap-2 text-sm">
                <span className="mt-1.5 shrink-0">
                  <CourseDot color={i.course.color} />
                </span>
                <Link
                  href={courseHref(i.course) ?? "/calendar"}
                  className={cn("min-w-0 flex-1", i.isExam && "font-semibold", i.kind === "key-date" && "italic")}
                >
                  {i.title}
                  <span className="block text-xs text-muted-foreground">
                    {[i.course.code, i.time, i.status].filter(Boolean).join(" · ")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------

const isDone = (i: TimelineItem) => i.status === "graded" || i.status === "submitted";

/** "This week", "Next week", "Last week", otherwise "Week of Dec 14". */
function weekName(w: string, thisWeek: string): string {
  if (w === thisWeek) return "This week";
  if (w === addDays(thisWeek, 7)) return "Next week";
  if (w === addDays(thisWeek, -7)) return "Last week";
  return `Week of ${formatDay(w, { month: "short", day: "numeric" })}`;
}

/** What shows on the right of a row: done items just say so; the rest give the time and status. */
function rowStatus(i: TimelineItem): string {
  if (isDone(i)) return i.status === "graded" ? "Graded" : "Handed in";
  return i.kind === "key-date"
    ? i.keyDateType === "no-class"
      ? "No class"
      : (i.keyDateType ?? "")
    : [i.time, i.status].filter(Boolean).join(" · ");
}

function WeekHeader({ w, thisWeek, items }: { w: string; thisWeek: string; items: TimelineItem[] }) {
  const tracked = items.filter((i) => i.kind !== "key-date");
  const done = tracked.filter(isDone).length;
  const allDone = tracked.length > 0 && done === tracked.length;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 border-b bg-muted/40 px-3 py-2">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
        <h3 className={cn("text-sm font-semibold", w === thisWeek && "text-primary")}>{weekName(w, thisWeek)}</h3>
        <span className="text-xs text-muted-foreground tabular-nums">
          {formatDay(w, { month: "short", day: "numeric" })} –{" "}
          {formatDay(addDays(w, 6), { month: "short", day: "numeric" })}
        </span>
      </div>
      {tracked.length > 0 && (
        <span
          className={cn(
            "inline-flex items-center gap-1 text-xs tabular-nums",
            allDone ? "font-medium text-primary" : "text-muted-foreground",
          )}
        >
          {allDone && <Check className="size-3.5" aria-hidden />}
          {allDone ? "All done" : `${done} of ${tracked.length} done`}
        </span>
      )}
    </div>
  );
}

export function ListView({ view, showPast }: { view: TimelineView; showPast: boolean }) {
  const thisWeek = startOfWeek(view.today);
  const groups = new Map<string, TimelineItem[]>();
  for (const i of view.items) {
    const w = startOfWeek(i.ymd);
    if (!groups.has(w)) groups.set(w, []);
    groups.get(w)!.push(i);
  }
  const allWeeks = [...groups.keys()].sort();
  const pastCount = allWeeks.filter((w) => w < thisWeek).length;
  const weeks = showPast ? allWeeks : allWeeks.filter((w) => w >= thisWeek);

  return (
    <ScrollArea label="Due dates by week" innerClassName="space-y-3">
      {pastCount > 0 && (
        <Link
          href={showPast ? "/calendar" : "/calendar?past=1"}
          className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          {showPast ? "Hide earlier weeks" : `Show ${pastCount} earlier week${pastCount > 1 ? "s" : ""}`}
        </Link>
      )}
      {weeks.length === 0 && <p className="text-sm text-muted-foreground">Nothing coming up.</p>}
      {weeks.map((w) => {
        return (
          <div key={w} className={cn("overflow-hidden rounded-lg border", w < thisWeek && "opacity-70")}>
            <WeekHeader w={w} thisWeek={thisWeek} items={groups.get(w)!} />
            <ul className="divide-y">
              {groups.get(w)!.map((i) => (
                <li
                  key={i.id}
                  className={cn(
                    "grid grid-cols-[3.25rem_1fr] items-start gap-x-3 gap-y-0.5 px-3 py-2 text-sm sm:grid-cols-[6.5rem_1fr_auto] sm:items-center sm:py-1.5",
                    (i.ymd < view.today || isDone(i)) && "text-muted-foreground",
                  )}
                >
                  <span className="tabular-nums text-muted-foreground">
                    <span className="sm:hidden">{formatDay(i.ymd, { weekday: "short", day: "numeric" })}</span>
                    <span className="max-sm:hidden">{formatDay(i.ymd)}</span>
                  </span>
                  <span className="flex min-w-0 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-2">
                    <span className="flex min-w-0 items-start gap-2 sm:items-center">
                      <span className="mt-1.5 shrink-0 sm:mt-0">
                        <CourseDot color={i.course.color} />
                      </span>
                      <Link
                        href={courseHref(i.course) ?? "/calendar"}
                        className={cn(
                          "min-w-0 hover:underline sm:truncate",
                          i.isExam && "font-semibold",
                          i.kind === "key-date" && "italic",
                        )}
                      >
                        {i.title}
                      </Link>
                      {isDone(i) && (
                        <Check className="mt-0.5 size-3.5 shrink-0 text-primary sm:mt-0" aria-label="Done" />
                      )}
                    </span>
                    <span className="shrink-0 pl-4 text-xs text-muted-foreground sm:pl-0">
                      {i.course.code}
                      <span className="sm:hidden">
                        {" · "}
                        {rowStatus(i)}
                      </span>
                    </span>
                  </span>
                  <span className="flex items-center gap-1 text-xs text-muted-foreground max-sm:hidden">
                    {rowStatus(i)}
                    {i.kind === "key-date" && <RemoveEventButton id={i.id} title={i.title} />}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </ScrollArea>
  );
}
