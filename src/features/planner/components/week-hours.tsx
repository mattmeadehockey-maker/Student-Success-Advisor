import Link from "next/link";
import { CourseDot } from "@/shared/components/course-chip";
import { InfoTitle } from "@/shared/components/info-button";
import { courseHref } from "@/features/planner/data/personal";
import type { StripDay } from "@/features/planner/data/today";
import { BUSY_WEEK_HOURS } from "@/shared/config";
import type { TimelineView } from "@/features/planner/data/timeline";
import { addDays, formatDay, startOfWeek } from "@/shared/lib/dates";
import { cn } from "@/shared/lib/utils";
import { barScale, segmentPercent } from "./hours-chart";
import { HoursInput } from "./hours-input";

const round1 = (n: number) => Math.round(n * 10) / 10;
const CHART_HEIGHT = 180;

/** This week's one picture: study time planned each day, stacked by course, against the student's daily limit. */
export function WeekHours({ days, capHours }: { days: StripDay[]; capHours: number }) {
  const total = days.reduce((s, d) => s + d.dueHours, 0);
  const plannedTotal = days.reduce((s, d) => s + d.plannedMinutes / 60, 0);
  const plannedHours = (d: StripDay) => d.plannedMinutes / 60;
  const { max, capPercent } = barScale(days.map(plannedHours), capHours);
  const busy = total >= BUSY_WEEK_HOURS;

  return (
    <section
      aria-labelledby="week-hours-title"
      className="rounded-[var(--radius-panel)] border bg-card p-4 shadow-[var(--shadow-box)] sm:p-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <InfoTitle
            id="week-hours-title"
            label="About study time planned"
            className="label-caps"
            note={
              <>
                Each bar is the study time scheduled that day; the dashed line is your daily limit (change it in
                Settings → Plan preferences).
              </>
            }
          >
            Study time planned
          </InfoTitle>
          <p className="figure text-4xl tabular-nums">
            {round1(plannedTotal)} h
            <span className={cn("ml-3 text-sm font-normal", busy ? "text-amber-700" : "text-muted-foreground")}>
              {round1(total)} h due{busy ? " · busy week" : ""}
            </span>
          </p>
        </div>
      </div>

      <div
        className="relative mt-6"
        style={{ height: CHART_HEIGHT }}
        role="img"
        aria-label="Planned study hours per day"
      >
        <div
          className="absolute inset-x-0 border-t border-dashed border-foreground/40"
          style={{ bottom: `${capPercent}%` }}
          aria-hidden
        />
        <span
          className="absolute right-0 rounded bg-card px-1 text-[10px] text-muted-foreground"
          style={{ bottom: `calc(${capPercent}% + 2px)` }}
        >
          Limit {round1(capHours)} h
        </span>
        <div className="absolute inset-0 grid grid-cols-7 items-end gap-1.5 sm:gap-3">
          {days.map((d) => (
            <div
              key={d.ymd}
              className="flex h-full flex-col justify-end"
              title={`${d.label}: ${round1(plannedHours(d))} h planned`}
            >
              <div className="flex flex-col-reverse overflow-hidden rounded-md">
                {d.plannedByCourse.map((c) => (
                  <div
                    key={c.code}
                    style={{
                      height: `${(segmentPercent(c.hours, max) / 100) * CHART_HEIGHT}px`,
                      backgroundColor: c.color,
                    }}
                    title={`${c.code}: ${round1(c.hours)} h`}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      {plannedTotal === 0 && <p className="mt-3 text-sm text-muted-foreground">Nothing scheduled yet.</p>}
      <div className="mt-2 grid grid-cols-7 gap-1.5 text-center text-[10px] sm:gap-3 sm:text-xs">
        {days.map((d) => (
          <div key={d.ymd} className={cn(d.isToday && "font-medium text-primary")}>
            <div className="truncate">{d.label.replace("Tomorrow", "Tmrw")}</div>
            <div className={cn("tabular-nums text-muted-foreground", plannedHours(d) > capHours && "text-amber-700")}>
              {d.plannedMinutes > 0 ? `${round1(plannedHours(d))} h` : "–"}
            </div>
            <div className="text-[11px] text-muted-foreground/80">
              {d.dueHours > 0 ? `due ${round1(d.dueHours)} h` : ""}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Where each hour figure comes from, with a box to set your own. */
export function HourEstimates({ days }: { days: StripDay[] }) {
  const rows = days.flatMap((d) =>
    d.items.filter((i) => i.kind === "due" && i.hours !== undefined).map((i) => ({ day: d.label, item: i })),
  );
  if (rows.length === 0) return null;
  return (
    <details className="rounded-[var(--radius-panel)] border bg-card px-6 py-4 shadow-[var(--shadow-box)]">
      <summary className="cursor-pointer text-sm font-medium">Hour estimates</summary>
      <InfoTitle
        as="p"
        wrapperClassName="mt-3"
        label="About hour estimates"
        className="text-sm text-muted-foreground"
        note={
          <>
            Without your own number we use a typical amount: about 5 h for an exam, 8 h for a final, 6 h for a paper or
            project, 4 h for other big work and 1 h for small work. Clear the box to go back.
          </>
        }
      >
        Type your own hours to replace a typical one.
      </InfoTitle>
      <table className="mt-3 w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-muted-foreground">
            <th className="py-1 font-normal">Assignment</th>
            <th className="py-1 font-normal">Due</th>
            <th className="py-1 font-normal">Source</th>
            <th className="py-1 text-right font-normal">Hours</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map(({ day, item }) => (
            <tr key={item.id}>
              <td className="py-1.5">
                <span className="flex items-center gap-2">
                  <CourseDot color={item.course.color} />
                  <Link href={courseHref(item.course) ?? "/planner/calendar"} className="truncate hover:underline">
                    {item.title}
                  </Link>
                </span>
              </td>
              <td className="py-1.5 text-muted-foreground">{day}</td>
              <td className="py-1.5 text-muted-foreground">{item.hoursSource === "yours" ? "Yours" : "Typical"}</td>
              <td className="py-1.5 text-right">
                <HoursInput
                  assignmentId={item.id}
                  value={item.estimatedHours ?? null}
                  typical={round1(item.hours ?? 1)}
                  title={item.title}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

const MAX_WEEKS = 16;

/** The semester's one picture: estimated hours due each week from now on, with busy weeks marked. */
export function SemesterHours({ timeline }: { timeline: TimelineView }) {
  const first = startOfWeek(timeline.today);
  const lastWithWork = Object.keys(timeline.weeks)
    .filter((w) => w >= first)
    .sort()
    .pop();
  if (!lastWithWork) return null;
  const weeks: string[] = [];
  for (let w = first; w <= lastWithWork && weeks.length < MAX_WEEKS; w = addDays(w, 7)) weeks.push(w);
  const top = Math.max(BUSY_WEEK_HOURS, ...weeks.map((w) => timeline.weeks[w]?.hours ?? 0)) * 1.1;
  const busyCount = weeks.filter((w) => timeline.weeks[w]?.busy).length;

  return (
    <section
      aria-labelledby="semester-hours-title"
      className="rounded-[var(--radius-panel)] border bg-card p-4 shadow-[var(--shadow-box)] sm:p-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <InfoTitle
            id="semester-hours-title"
            label="About work due by week"
            className="label-caps"
            note={
              <>
                Estimated hours of work due each week. Weeks with {BUSY_WEEK_HOURS} h or more, or two exams, count as
                busy.
              </>
            }
          >
            Work due by week
          </InfoTitle>
          <p className="figure text-4xl tabular-nums">
            {busyCount} busy {busyCount === 1 ? "week" : "weeks"}
            <span className="ml-3 text-sm font-normal text-muted-foreground">in the next {weeks.length}</span>
          </p>
        </div>
      </div>
      <div className="relative mt-6" style={{ height: CHART_HEIGHT }} role="img" aria-label="Hours due per week">
        <div
          className="absolute inset-x-0 border-t border-dashed border-foreground/40"
          style={{ bottom: `${(BUSY_WEEK_HOURS / top) * 100}%` }}
          aria-hidden
        />
        <span
          className="absolute right-0 rounded bg-card px-1 text-[10px] text-muted-foreground"
          style={{ bottom: `calc(${(BUSY_WEEK_HOURS / top) * 100}% + 2px)` }}
        >
          Busy {BUSY_WEEK_HOURS} h
        </span>
        <div className="absolute inset-0 flex items-end gap-1.5">
          {weeks.map((w) => {
            const l = timeline.weeks[w];
            const h = l?.hours ?? 0;
            return (
              <div
                key={w}
                className="flex h-full max-w-16 flex-1 flex-col justify-end"
                title={`Week of ${formatDay(w, { month: "short", day: "numeric" })}: ${round1(h)} h${l?.exams ? `, ${l.exams} exam${l.exams > 1 ? "s" : ""}` : ""}`}
              >
                <div
                  className={cn("rounded-md", l?.busy ? "bg-amber-500" : "bg-primary/70")}
                  style={{ height: `${Math.max((h / top) * CHART_HEIGHT, h > 0 ? 3 : 0)}px` }}
                />
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-2 flex gap-1.5 text-center text-[11px] text-muted-foreground">
        {weeks.map((w) => (
          <div key={w} className="max-w-16 flex-1 truncate">
            {formatDay(w, { month: "numeric", day: "numeric" })}
          </div>
        ))}
      </div>
    </section>
  );
}
