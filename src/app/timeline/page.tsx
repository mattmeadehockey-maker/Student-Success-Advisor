import { ChevronLeft, ChevronRight, Flame } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading, NoData } from "@/components/app-shell/no-data";
import { PageHeader } from "@/components/app-shell/page-header";
import { CourseDot } from "@/components/course-chip";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { getTimelineView, type TimelineItem, type TimelineView } from "@/lib/data/timeline";
import { addDays, addMonths, formatDay, isValidMonth, monthGrid, monthOf, startOfWeek } from "@/lib/dates";
import { HEAVY_WEEK_EXAMS, HEAVY_WEEK_HOURS, type WeekLoad } from "@/lib/plan/load";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Timeline" };

/** Items shown per calendar day before the rest fold into "+N more". */
const MAX_DAY_ITEMS = 2;

export default function TimelinePage({ searchParams }: PageProps<"/timeline">) {
  return (
    <>
      <PageHeader title="Timeline" description="Every deadline and exam across your classes" />
      <Suspense fallback={<Loading label="timeline" />}>
        <TimelineContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function TimelineContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const view = await getTimelineView();
  if (!view) return <NoData />;

  const mode = sp.view === "list" ? "list" : "calendar";
  const monthParam = typeof sp.month === "string" ? sp.month : undefined;
  const month = isValidMonth(monthParam) ? monthParam : monthOf(view.today);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2">
        <nav className="inline-flex rounded-lg border p-0.5 text-sm" aria-label="View">
          {(["calendar", "list"] as const).map((v) => (
            <Link
              key={v}
              href={v === "list" ? "/timeline?view=list" : `/timeline?month=${month}`}
              aria-current={mode === v ? "page" : undefined}
              className={cn(
                "rounded-md px-3 py-1 capitalize text-muted-foreground hover:text-foreground",
                mode === v && "bg-muted text-foreground",
              )}
            >
              {v}
            </Link>
          ))}
        </nav>
        {mode === "calendar" && <MonthNav month={month} today={view.today} />}
        <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1">
          <Legend view={view} />
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <Flame className="size-3.5 text-amber-600" aria-hidden />
            Heavy week: {HEAVY_WEEK_HOURS}+ hours due or {HEAVY_WEEK_EXAMS}+ exams
          </p>
        </div>
      </div>

      {mode === "calendar" ? (
        <CalendarView view={view} month={month} />
      ) : (
        <ListView view={view} showPast={sp.past === "1"} />
      )}
    </div>
  );
}

function MonthNav({ month, today }: { month: string; today: string }) {
  const monthLabel = formatDay(`${month}-01`, { month: "long", year: "numeric" });
  return (
    <div className="flex items-center gap-1">
      <Link
        href={`/timeline?month=${addMonths(month, -1)}`}
        className="rounded-md p-1 hover:bg-muted"
        aria-label="Previous month"
      >
        <ChevronLeft className="size-4" />
      </Link>
      <h2 className="min-w-36 text-center text-sm font-semibold">{monthLabel}</h2>
      <Link
        href={`/timeline?month=${addMonths(month, 1)}`}
        className="rounded-md p-1 hover:bg-muted"
        aria-label="Next month"
      >
        <ChevronRight className="size-4" />
      </Link>
      {month !== monthOf(today) && (
        <Link href="/timeline" className="ml-1 text-xs text-muted-foreground hover:text-foreground">
          This month
        </Link>
      )}
    </div>
  );
}

function Legend({ view }: { view: TimelineView }) {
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

function LoadLabel({ load, compact = false }: { load: WeekLoad | undefined; compact?: boolean }) {
  if (!load) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs tabular-nums",
        load.heavy ? "font-medium text-amber-800 dark:text-amber-300" : "text-muted-foreground",
      )}
    >
      {load.heavy && <Flame className="size-3.5 text-amber-600" aria-label="Heavy week" />}
      {Math.round(load.hours)}h{!compact && load.exams > 0 && ` · ${load.exams} exam${load.exams > 1 ? "s" : ""}`}
    </span>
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
      href={`/courses/${item.course.id}`}
      className={cn(
        "block shrink-0 truncate rounded-sm border-l-[3px] bg-muted/40 px-1.5 text-xs leading-[18px] hover:bg-muted",
        (past || done) && "opacity-60",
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

function CalendarView({ view, month }: { view: TimelineView; month: string }) {
  const weeks = monthGrid(month);
  const byDay = new Map<string, TimelineItem[]>();
  for (const i of view.items) {
    if (!byDay.has(i.ymd)) byDay.set(i.ymd, []);
    byDay.get(i.ymd)!.push(i);
  }
  const monthLabel = formatDay(`${month}-01`, { month: "long", year: "numeric" });

  return (
    <section
      aria-label={`Calendar for ${monthLabel}`}
      className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border"
    >
      <div className="grid shrink-0 grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] border-b bg-muted/40 text-xs font-medium text-muted-foreground">
        <div className="px-2 py-1">Load</div>
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="px-2 py-1">
            {d}
          </div>
        ))}
      </div>
      <div className="grid min-h-0 flex-1" style={{ gridTemplateRows: `repeat(${weeks.length}, minmax(0, 1fr))` }}>
        {weeks.map((week) => {
          const load = view.weeks[week[0]];
          return (
            <div
              key={week[0]}
              className={cn(
                "grid min-h-0 grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] border-b last:border-b-0",
                load?.heavy && "bg-amber-500/[0.07]",
              )}
            >
              <div className="border-r px-2 py-1">
                <LoadLabel load={load} compact />
              </div>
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
                      "flex min-h-0 flex-col gap-0.5 overflow-hidden border-r p-1 last:border-r-0",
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
                    {shown.map((i) => (
                      <ItemChip key={i.id} item={i} today={view.today} />
                    ))}
                    {hidden.length > 0 && (
                      <span
                        className="shrink-0 truncate px-1.5 text-xs leading-[18px] text-muted-foreground"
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
    </section>
  );
}

// ---------------------------------------------------------------------------

function ListView({ view, showPast }: { view: TimelineView; showPast: boolean }) {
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
    <ScrollArea label="Deadlines by week" rows="li" innerClassName="space-y-3">
      {pastCount > 0 && (
        <Link
          href={showPast ? "/timeline?view=list" : "/timeline?view=list&past=1"}
          className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          {showPast ? "Hide earlier weeks" : `Show ${pastCount} earlier week${pastCount > 1 ? "s" : ""}`}
        </Link>
      )}
      {weeks.length === 0 && <p className="text-sm text-muted-foreground">Nothing coming up.</p>}
      {weeks.map((w) => {
        const load = view.weeks[w];
        return (
          <div
            key={w}
            className={cn(
              "overflow-hidden rounded-lg border",
              load?.heavy && "border-amber-500/50",
              w < thisWeek && "opacity-70",
            )}
          >
            <div
              className={cn(
                "flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5",
                load?.heavy ? "bg-amber-500/10" : "bg-muted/40",
              )}
            >
              <h3 className="text-sm font-semibold">
                {formatDay(w, { month: "short", day: "numeric" })} –{" "}
                {formatDay(addDays(w, 6), { month: "short", day: "numeric" })}
                {w === thisWeek && (
                  <Badge variant="secondary" className="ml-2">
                    This week
                  </Badge>
                )}
                {load?.heavy && <span className="ml-2 text-amber-800 dark:text-amber-300">Heavy week</span>}
              </h3>
              <LoadLabel load={load} />
            </div>
            <ul className="divide-y">
              {groups.get(w)!.map((i) => (
                <li
                  key={i.id}
                  className={cn(
                    "grid grid-cols-[6.5rem_1fr_auto] items-center gap-3 px-3 py-1.5 text-sm",
                    i.ymd < view.today && "text-muted-foreground",
                  )}
                >
                  <span className="tabular-nums text-muted-foreground">{formatDay(i.ymd)}</span>
                  <span className="flex min-w-0 items-center gap-2">
                    <CourseDot color={i.course.color} />
                    <Link
                      href={`/courses/${i.course.id}`}
                      className={cn(
                        "truncate hover:underline",
                        i.isExam && "font-semibold",
                        i.kind === "key-date" && "italic",
                      )}
                    >
                      {i.title}
                    </Link>
                    <span className="shrink-0 text-xs text-muted-foreground">{i.course.code}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {i.kind === "key-date"
                      ? i.keyDateType === "no-class"
                        ? "No class"
                        : i.keyDateType
                      : [i.time, i.status].filter(Boolean).join(" · ")}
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
