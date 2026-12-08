import Link from "next/link";
import { getStatisticsContext } from "@/shared/data/statistics";
import { standingFor } from "@/shared/data/cached-stats";
import { CourseDot } from "@/shared/components/course-chip";
import { Ring } from "@/shared/components/ring";
import { StandingBadge } from "@/shared/components/standing-badge";
import { formatDay, startOfWeek } from "@/shared/lib/dates";
import { cn } from "@/shared/lib/utils";
import { courseHref } from "@/features/planner/data/personal";
import { getTimelineView } from "@/features/planner/data/timeline";
import { hoursRing, type RingValue } from "@/features/home/lib/rings";
import { goalsFor, onTimeFor } from "@/features/home/data/rings";
import { headlineFor } from "./headline-section";

function RingCard({ ring, tone }: { ring: RingValue; tone?: "primary" | "warn" }) {
  return (
    <figure className="flex items-center gap-4 rounded-[var(--radius-panel)] border bg-card p-4 text-left shadow-[var(--shadow-box)] md:flex-col md:gap-3 md:p-6 md:text-center">
      <Ring fraction={ring.fraction} tone={tone} className="shrink-0 max-md:scale-[0.7] max-md:-m-5">
        <span className="figure text-3xl tabular-nums">{ring.display}</span>
      </Ring>
      <figcaption>
        <div className="label-caps">{ring.label}</div>
        <p className="mt-1 max-w-[30ch] text-xs text-muted-foreground md:mx-auto md:max-w-[22ch]">{ring.definition}</p>
      </figcaption>
    </figure>
  );
}

/** Today: three rings that each say what they count, one coaching line, and what is next. */
export async function TodayOverview({ semesterId }: { semesterId: string | undefined }) {
  const ctx = await getStatisticsContext(semesterId);
  const standing = standingFor(ctx);
  const [{ headline }, timeline] = await Promise.all([headlineFor(semesterId), getTimelineView()]);

  const today = timeline?.today;
  const load = timeline && today ? timeline.weeks[startOfWeek(today)] : undefined;
  const goals = goalsFor(ctx.courses);
  const hours = hoursRing(load?.hours ?? 0);
  const onTime = onTimeFor(ctx.courses, new Date());

  const open = (s: string | null) => s !== "graded" && s !== "submitted";
  const upcoming =
    timeline && today
      ? timeline.items.filter((i) => i.ymd >= today && (i.kind === "key-date" ? i.isExam : open(i.status)))
      : [];
  const coaching = headline.doThis ?? headline.heads ?? headline.win;

  return (
    <div className="flex flex-col gap-6">
      <section aria-label="Today's rings" className="grid gap-4 md:grid-cols-3">
        <RingCard ring={goals} />
        <RingCard ring={hours} tone={hours.over ? "warn" : "primary"} />
        <RingCard ring={onTime} />
      </section>

      {coaching && (
        <section
          aria-label="Suggestion"
          className="rounded-[var(--radius-panel)] border bg-card px-6 py-5 shadow-[var(--shadow-box)]"
        >
          <p className="text-lg font-light">{coaching.title}</p>
          <p className="mt-1 text-sm text-muted-foreground">{coaching.detail}</p>
          {coaching.action && (
            <Link
              href={coaching.action.href}
              className="mt-2 inline-block text-sm font-medium text-primary hover:underline"
            >
              {coaching.action.label} →
            </Link>
          )}
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <section
          aria-labelledby="today-next"
          className="rounded-[var(--radius-panel)] border bg-card p-6 shadow-[var(--shadow-box)]"
        >
          <div className="mb-2 flex items-baseline justify-between">
            <h2 id="today-next" className="label-caps">
              Next up
            </h2>
            <Link href="/planner/plan?view=week" className="text-xs font-medium text-primary hover:underline">
              Open plan →
            </Link>
          </div>
          {upcoming.length === 0 ? (
            <p className="py-2 text-sm text-muted-foreground">Nothing due soon.</p>
          ) : (
            <ul className="divide-y">
              {upcoming.slice(0, 6).map((i) => (
                <li key={`${i.kind}:${i.id}`} className="flex items-center gap-2 py-2 text-sm">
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
                      i.isExam ? "font-medium text-amber-700" : "text-muted-foreground",
                    )}
                  >
                    {formatDay(i.ymd, { weekday: "short", month: "short", day: "numeric" })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="today-courses"
          className="rounded-[var(--radius-panel)] border bg-card p-6 shadow-[var(--shadow-box)]"
        >
          <h2 id="today-courses" className="label-caps mb-2">
            Your courses
          </h2>
          <ul className="divide-y">
            {standing.rows.map((r) => (
              <li key={r.courseId} className="flex items-center gap-3 py-2 text-sm">
                <CourseDot color={r.color} />
                <Link
                  href={`/courses/${r.courseId}`}
                  className="min-w-0 flex-1 truncate font-medium hover:underline"
                  title={r.name}
                >
                  {r.code}
                </Link>
                <span className="tabular-nums">
                  {r.percent === null ? "—" : `${r.percent.toFixed(1)}% ${r.letter ?? ""}`}
                </span>
                <StandingBadge standing={r.standing} className="hidden shrink-0 sm:inline-flex" />
              </li>
            ))}
          </ul>
        </section>
      </div>

      <details className="rounded-[var(--radius-panel)] border bg-card px-6 py-4 text-sm shadow-[var(--shadow-box)]">
        <summary className="cursor-pointer font-medium">How these are measured</summary>
        <ul className="mt-3 space-y-2 text-muted-foreground">
          {[goals, hours, onTime].map((r) => (
            <li key={r.label}>
              <span className="font-medium text-foreground">{r.label}.</span> {r.definition}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

export function TodayOverviewSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 md:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="h-64 animate-pulse rounded-[var(--radius-panel)] border bg-muted/40" />
        ))}
      </div>
      <div className="h-40 animate-pulse rounded-[var(--radius-panel)] border bg-muted/40" />
    </div>
  );
}
