import Link from "next/link";
import { getStatisticsContext } from "@/shared/data/statistics";
import { standingFor } from "@/shared/data/cached-stats";
import { CourseDot } from "@/shared/components/course-chip";
import { StandingBadge } from "@/shared/components/standing-badge";
import { addDays, formatDay, startOfWeek } from "@/shared/lib/dates";
import { cn } from "@/shared/lib/utils";
import { courseHref } from "@/features/planner/data/personal";
import { getTimelineView } from "@/features/planner/data/timeline";
import { headlineFor } from "./headline-section";
import type { HeadlineCard } from "@/features/home/lib/headline";
import { LoadLabel } from "@/features/planner/components/load-label";

const pct = (n: number) => `${Math.round(n)}%`;
const pts = (n: number) => `${(Math.round(n * 10) / 10).toFixed(1)} pts`;

function Tile({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: "good" | "warn" }) {
  return (
    <div className="min-w-0 rounded-md border bg-card px-3 py-2.5">
      <div className="label-caps">{label}</div>
      <div className="truncate text-xl font-bold tabular-nums">{value}</div>
      {note && (
        <div
          className={cn(
            "truncate text-xs text-muted-foreground",
            tone === "good" && "text-emerald-700 dark:text-emerald-400",
            tone === "warn" && "text-amber-700 dark:text-amber-400",
          )}
        >
          {note}
        </div>
      )}
    </div>
  );
}

function Finding({
  label,
  card,
  empty,
  bar,
}: {
  label: string;
  card: HeadlineCard | null;
  empty: string;
  bar: string;
}) {
  return (
    <article className={cn("min-w-0 rounded-md border border-l-4 bg-card px-3 py-2.5", bar)}>
      <h3 className="label-caps">{label}</h3>
      {card ? (
        <>
          <p className="line-clamp-2 text-sm font-bold">{card.title}</p>
          {card.action && (
            <Link href={card.action.href} className="text-xs font-medium text-primary hover:underline">
              {card.action.label} →
            </Link>
          )}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{empty}</p>
      )}
    </article>
  );
}

/** Home on one screen: four numbers, the courses, what's coming up, and the three findings. */
export async function HomeOverview({ semesterId }: { semesterId: string | undefined }) {
  const ctx = await getStatisticsContext(semesterId);
  const standing = standingFor(ctx);
  const [{ headline }, timeline] = await Promise.all([headlineFor(semesterId), getTimelineView()]);
  const rows = standing.rows;
  const graded = rows.filter((r) => r.percent !== null);
  const average = graded.length ? graded.reduce((s, r) => s + (r.percent ?? 0), 0) / graded.length : null;
  const closest = rows
    .filter((r) => r.gapToNext !== null && r.nextLetter)
    .sort((a, b) => (a.gapToNext ?? 0) - (b.gapToNext ?? 0))[0];
  const atRisk = rows.filter((r) => r.standing === "at-risk" || r.standing === "watch").length;

  const today = timeline?.today;
  const open = (s: string | null) => s !== "graded" && s !== "submitted";
  const upcoming =
    timeline && today
      ? timeline.items.filter((i) => i.ymd >= today && (i.kind === "key-date" ? i.isExam : open(i.status)))
      : [];
  const weekEnd = today ? addDays(startOfWeek(today), 6) : "";
  const dueThisWeek = upcoming.filter((i) => i.ymd <= weekEnd).length;
  const load = timeline && today ? timeline.weeks[startOfWeek(today)] : undefined;
  const weeks = timeline && today ? Array.from({ length: 4 }, (_, i) => addDays(startOfWeek(today), i * 7)) : [];
  const maxHours = Math.max(1, ...weeks.map((w) => timeline?.weeks[w]?.hours ?? 0));

  return (
    <div className="flex flex-col gap-3">
      <section aria-label="At a glance" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile
          label="Average grade"
          value={average === null ? "—" : `${average.toFixed(1)}%`}
          note={atRisk ? `${atRisk} course${atRisk > 1 ? "s" : ""} to watch` : "All courses on track"}
          tone={atRisk ? "warn" : "good"}
        />
        <Tile
          label="Due this week"
          value={String(dueThisWeek)}
          note={
            load
              ? `${Math.round(load.hours)}h of work${load.exams ? ` · ${load.exams} exam${load.exams > 1 ? "s" : ""}` : ""}`
              : undefined
          }
          tone={load?.busy ? "warn" : undefined}
        />
        <Tile
          label="Waiting for a score"
          value={standing.total ? pct(standing.total.pendingShare) : "—"}
          note="of your final grades"
        />
        <Tile
          label="Closest letter jump"
          value={closest ? (closest.gapToNext !== null ? pts(closest.gapToNext) : "—") : "—"}
          note={closest ? `${closest.code} to ${closest.nextLetter}` : "Nothing close yet"}
          tone={closest ? "good" : undefined}
        />
      </section>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="home-courses" className="rounded-md border bg-card px-3 py-2.5">
          <h2 id="home-courses" className="label-caps mb-1">
            Courses
          </h2>
          <ul className="divide-y">
            {rows.map((r) => (
              <li key={r.courseId} className="flex items-center gap-3 py-1.5 text-sm">
                <Link
                  href={`/courses/${r.courseId}`}
                  className="flex w-24 shrink-0 items-center gap-2 truncate font-bold hover:text-primary hover:underline"
                  title={r.name}
                >
                  <CourseDot color={r.color} />
                  <span className="truncate">{r.code}</span>
                </Link>
                <div
                  className="flex h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-muted"
                  role="img"
                  aria-label={`${pct(r.gradedShare)} of the final grade is graded`}
                  title={`${pct(r.gradedShare)} graded${r.pendingShare > 0 ? `, ${pct(r.pendingShare)} waiting for a score` : ""}`}
                >
                  <div
                    className="h-full"
                    style={{ width: `${Math.min(r.gradedShare, 100)}%`, backgroundColor: r.color }}
                  />
                  {r.pendingShare > 0 && (
                    <div
                      className="h-full opacity-35"
                      style={{ width: `${Math.min(r.pendingShare, 100 - r.gradedShare)}%`, backgroundColor: r.color }}
                    />
                  )}
                </div>
                <span className="w-20 shrink-0 text-right tabular-nums">
                  {r.percent === null ? "—" : `${r.percent.toFixed(1)}% ${r.letter ?? ""}`}
                </span>
                <StandingBadge standing={r.standing} className="hidden shrink-0 sm:inline-flex" />
              </li>
            ))}
          </ul>
          <p className="mt-1 text-[11px] text-muted-foreground">Bar: share of the final grade scored so far</p>
        </section>

        <section aria-labelledby="home-coming" className="rounded-md border bg-card px-3 py-2.5">
          <div className="mb-1 flex items-baseline justify-between">
            <h2 id="home-coming" className="label-caps">
              Coming up
            </h2>
            <Link href="/planner/plan" className="text-xs font-medium text-primary hover:underline">
              Open plan →
            </Link>
          </div>
          {upcoming.length === 0 ? (
            <p className="py-2 text-sm text-muted-foreground">Nothing due soon.</p>
          ) : (
            <ul className="divide-y">
              {upcoming.slice(0, 5).map((i) => (
                <li key={`${i.kind}:${i.id}`} className="flex items-center gap-2 py-1.5 text-sm">
                  <CourseDot color={i.course.color} />
                  <Link
                    href={courseHref(i.course) ?? "/planner/calendar"}
                    className="min-w-0 flex-1 truncate hover:underline"
                  >
                    {i.title}
                  </Link>
                  <span
                    className={cn(
                      "shrink-0 text-xs",
                      i.isExam ? "font-medium text-amber-700 dark:text-amber-400" : "text-muted-foreground",
                    )}
                  >
                    {formatDay(i.ymd, { weekday: "short", month: "short", day: "numeric" })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section aria-label="Findings" className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <Finding label="Win" card={headline.win} empty="Nothing stands out yet." bar="border-l-emerald-500" />
        <Finding label="Heads up" card={headline.heads} empty="Nothing needs attention." bar="border-l-amber-500" />
        <Finding
          label="Do this"
          card={headline.doThis}
          empty="No letter is close enough to suggest one."
          bar="border-l-primary"
        />
        <article className="min-w-0 rounded-md border bg-card px-3 py-2.5">
          <h3 className="label-caps">Next 4 weeks</h3>
          <div className="mt-1 flex h-10 items-end gap-2" role="img" aria-label="Hours of work due per week">
            {weeks.map((w) => {
              const l = timeline?.weeks[w];
              return (
                <div key={w} className="flex flex-1 flex-col items-center gap-0.5" title={`Week of ${w}`}>
                  <div
                    className={cn("w-full rounded-sm", l?.busy ? "bg-amber-500" : "bg-primary/60")}
                    style={{ height: `${Math.max(((l?.hours ?? 0) / maxHours) * 28, 3)}px` }}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-1 flex gap-2 text-[11px] text-muted-foreground">
            {weeks.map((w) => (
              <span key={w} className="flex flex-1 justify-center">
                <LoadLabel load={timeline?.weeks[w]} compact />
              </span>
            ))}
          </div>
        </article>
      </section>
    </div>
  );
}

export function HomeOverviewSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-[72px] animate-pulse rounded-md border bg-muted/40" />
        ))}
      </div>
      <div className="h-56 animate-pulse rounded-md border bg-muted/40" />
    </div>
  );
}
