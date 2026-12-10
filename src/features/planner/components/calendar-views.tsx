import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { CourseDot } from "@/shared/components/course-chip";
import { ScrollArea } from "@/shared/ui/scroll-area";
import { RemoveEventButton } from "./add-event";
import { ItemOpener } from "./calendar-board";
import type { TimelineItem, TimelineView } from "@/features/planner/data/timeline";
import { addDays, addMonths, formatDay, monthOf, startOfWeek } from "@/shared/lib/dates";
import { blockEnd, blockName, blockStart } from "@/features/planner/plan/list-weeks";
import { cn } from "@/shared/lib/utils";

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

const isDone = (i: TimelineItem) => i.status === "graded" || i.status === "submitted";

/** What shows on the right of a row: done items just say so; the rest give the time and status. */
function rowStatus(i: TimelineItem): string {
  if (isDone(i)) return i.status === "graded" ? "Graded" : "Handed in";
  return i.kind === "key-date"
    ? i.keyDateType === "no-class"
      ? "No class"
      : i.keyDateType === "exam"
        ? ["Exam", i.time].filter(Boolean).join(" · ")
        : (i.time ?? "")
    : [i.time, i.status].filter(Boolean).join(" · ");
}

function WeekHeader({
  title,
  start,
  end,
  current,
  items,
}: {
  title: string;
  start: string;
  end: string;
  current: boolean;
  items: TimelineItem[];
}) {
  const tracked = items.filter((i) => i.kind !== "key-date");
  const done = tracked.filter(isDone).length;
  const allDone = tracked.length > 0 && done === tracked.length;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 border-b bg-muted/40 px-3 py-2">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
        <h3 className={cn("text-sm font-semibold", current && "text-primary")}>{title}</h3>
        <span className="text-xs text-muted-foreground tabular-nums">
          {formatDay(start, { month: "short", day: "numeric" })} – {formatDay(end, { month: "short", day: "numeric" })}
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
          {allDone ? "All done" : `${done} of ${tracked.length} assignment${tracked.length === 1 ? "" : "s"} done`}
        </span>
      )}
    </div>
  );
}

const linkClass = "text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline";

export function ListView({
  view,
  showPast,
  showEarlierDays,
}: {
  view: TimelineView;
  showPast: boolean;
  showEarlierDays: boolean;
}) {
  const today = view.today;
  const monday = startOfWeek(today);
  const dayLabel = (ymd: string) => formatDay(ymd, { month: "short", day: "numeric" });
  const href = (past: boolean, earlier: boolean) => {
    const q = [past && "past=1", earlier && "earlier=1"].filter(Boolean).join("&");
    return q ? `/calendar?${q}` : "/calendar";
  };

  const earlierDays = view.items.filter((i) => i.ymd >= monday && i.ymd < today);
  const upcoming = new Map<string, TimelineItem[]>();
  for (const i of view.items) {
    if (i.ymd < today) continue;
    const b = blockStart(i.ymd, today);
    if (!upcoming.has(b)) upcoming.set(b, []);
    upcoming.get(b)!.push(i);
  }
  const blocks = [...upcoming.keys()].sort();
  const pastGroups = new Map<string, TimelineItem[]>();
  for (const i of view.items) {
    if (i.ymd >= monday) continue;
    const w = startOfWeek(i.ymd);
    if (!pastGroups.has(w)) pastGroups.set(w, []);
    pastGroups.get(w)!.push(i);
  }
  const pastWeeks = [...pastGroups.keys()].sort();
  const earlierShown = showEarlierDays ? earlierDays : [];

  const renderRow = (i: TimelineItem) => (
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
          <ItemOpener
            item={i}
            courses={view.courses.map((c) => ({ id: c.id, code: c.code }))}
            className={cn(
              "min-w-0 pr-1 text-left hover:underline sm:truncate",
              i.isExam && "font-semibold",
              i.kind === "key-date" && "italic",
            )}
          />
          {isDone(i) && <Check className="mt-0.5 size-3.5 shrink-0 text-primary sm:mt-0" aria-label="Done" />}
        </span>
        <span className="shrink-0 pl-4 text-xs text-muted-foreground sm:pl-0">
          {i.course.code}
          {rowStatus(i) && <span className="sm:hidden">{` · ${rowStatus(i)}`}</span>}
        </span>
      </span>
      <span className="flex items-center gap-1 text-xs text-muted-foreground max-sm:hidden">
        {rowStatus(i)}
        {i.kind === "key-date" && <RemoveEventButton id={i.mine?.id ?? i.id} title={i.title} />}
      </span>
    </li>
  );

  return (
    <ScrollArea label="Due dates by week" innerClassName="space-y-3">
      {earlierDays.length > 0 && (
        <Link href={href(showPast, !showEarlierDays)} className={linkClass}>
          {showEarlierDays ? "Hide earlier this week" : "Show earlier this week"}
        </Link>
      )}
      {blocks.length === 0 && earlierShown.length === 0 && (
        <p className="text-sm text-muted-foreground">Nothing coming up.</p>
      )}
      {blocks.map((start) => {
        const items = start === today ? [...earlierShown, ...upcoming.get(start)!] : upcoming.get(start)!;
        return (
          <div key={start} className="overflow-hidden rounded-lg border">
            <WeekHeader
              title={blockName(start, today, dayLabel)}
              start={start === today && showEarlierDays && earlierDays.length > 0 ? monday : start}
              end={blockEnd(start, today)}
              current={start === today}
              items={items}
            />
            <ul className="divide-y">{items.map(renderRow)}</ul>
          </div>
        );
      })}
      {pastWeeks.length > 0 && (
        <Link href={href(!showPast, showEarlierDays)} className={linkClass}>
          {showPast ? "Hide earlier weeks" : `Show ${pastWeeks.length} earlier week${pastWeeks.length > 1 ? "s" : ""}`}
        </Link>
      )}
      {showPast &&
        [...pastWeeks].reverse().map((w) => (
          <div key={w} className="overflow-hidden rounded-lg border opacity-70">
            <WeekHeader
              title={`Week of ${dayLabel(w)}`}
              start={w}
              end={addDays(w, 6)}
              current={false}
              items={pastGroups.get(w)!}
            />
            <ul className="divide-y">{pastGroups.get(w)!.map(renderRow)}</ul>
          </div>
        ))}
    </ScrollArea>
  );
}
