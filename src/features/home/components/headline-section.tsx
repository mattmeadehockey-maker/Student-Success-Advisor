import Link from "next/link";
import { getStatisticsContext } from "@/shared/data/statistics";
import { CONFIDENCE_THRESHOLDS, DRIVER_MIN_GROUP } from "@/shared/config";
import { cn } from "@/shared/lib/utils";
import { gradebookAudit } from "@/features/data/lib/audit";
import { submissionTiming } from "@/features/insights/lib/canvas-data";
import { crunchPenalty, earlyWarning, journalInsights } from "@/features/insights/lib/drivers";
import { buildHeadline, type HeadlineCard } from "@/features/home/lib/headline";
import { focusRanking } from "@/features/planner/lib/next";
import { stillWorthMost, whereHeaded } from "@/features/planner/lib/outlook";
import { personalRecords } from "@/features/insights/lib/records";
import { computeStanding } from "@/features/home/lib/standing";
import { ConfidenceLabel } from "@/shared/components/confidence-label";
import { CourseLink, Figure } from "@/features/insights/components/driver-parts";
import { HeadedBox, WorthMostBox } from "./overview-boxes";
import { StatBoxSkeleton } from "@/shared/components/stat-box";

/** The strip's cards, in the site map's order (Home): the win, the warning, the one thing to do, then the habit. */
const TONE = {
  win: { id: "win", label: "Win", bar: "border-t-emerald-500" },
  heads: { id: "heads-up", label: "Heads up", bar: "border-t-amber-500" },
  doThis: { id: "do-this", label: "Do this", bar: "border-t-primary" },
} as const;

function Card({
  tone,
  card,
  empty,
  courses,
}: {
  tone: keyof typeof TONE;
  card: HeadlineCard | null;
  empty: string;
  courses: Map<string, { code: string; color: string }>;
}) {
  const course = card?.courseId ? courses.get(card.courseId) : undefined;
  return (
    <article
      id={TONE[tone].id}
      className={cn(
        "flex min-w-0 scroll-mt-16 flex-col gap-2 rounded-md border border-t-4 bg-card p-4",
        TONE[tone].bar,
      )}
    >
      <header className="flex items-start justify-between gap-3">
        <h3 className="label-caps">{TONE[tone].label}</h3>
        {card && <ConfidenceLabel sampleSize={card.sample} quietWhenStrong />}
      </header>
      {card ? (
        <>
          <p className="text-sm font-bold">{card.title}</p>
          <p className="text-sm text-muted-foreground">{card.detail}</p>
          <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs">
            {course && card.courseId && <CourseLink courseId={card.courseId} code={course.code} color={course.color} />}
            {card.action && (
              <Link
                href={card.action.href}
                className="ml-auto inline-flex h-7 items-center rounded-md border bg-background px-2.5 font-medium text-primary hover:bg-muted"
              >
                {card.action.label} →
              </Link>
            )}
          </div>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{empty}</p>
      )}
    </article>
  );
}

/** The headline strip's numbers: built from the same calculations as the Insights and Planner sections. */
async function headlineFor(semesterId: string | undefined) {
  const ctx = await getStatisticsContext(semesterId);
  const now = new Date();
  const scored = { timeZone: ctx.timeZone, semesterStart: ctx.semesterStart };
  const headline = buildHeadline(
    {
      standing: computeStanding(ctx.courses, scored),
      records: personalRecords(ctx.courses, scored),
      audit: gradebookAudit(ctx.courses, { ...scored, now }),
      earlyWarning: earlyWarning(ctx.courses, ctx.examKeyDates, scored, now),
      focus: focusRanking(ctx.courses, ctx.scaleRows, scored),
      timing: submissionTiming(ctx.courses, scored),
      crunch: crunchPenalty(ctx.courses, ctx.examDates, scored),
      journal: journalInsights(ctx.courses, ctx.journal, scored),
    },
    ctx.scoredCount,
  );
  const courses = new Map(ctx.courses.map((c) => [c.id, { code: c.code, color: c.color }]));
  return { headline, courses };
}

/**
 * Home's headline strip: Win, Heads up, Do this, What's working. Each card is the top finding of the section it
 * summarises, so the strip never says something the sections below it don't.
 */
export async function HeadlineSection({ semesterId }: { semesterId: string | undefined }) {
  const { headline, courses } = await headlineFor(semesterId);
  const working = headline.working;

  return (
    <section aria-label="Headlines" className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <Card
        tone="win"
        card={headline.win}
        empty="Nothing stands out yet. It needs a few more graded scores."
        courses={courses}
      />
      <Card tone="heads" card={headline.heads} empty="Nothing needs your attention right now." courses={courses} />
      <Card
        tone="doThis"
        card={headline.doThis}
        empty="No course is close enough to its next letter to suggest one."
        courses={courses}
      />
      <article
        id="whats-working"
        className="flex min-w-0 scroll-mt-16 flex-col gap-2 rounded-md border border-t-4 border-t-sky-500 bg-card p-4"
      >
        <header className="flex items-start justify-between gap-3">
          <h3 className="label-caps">What&apos;s working</h3>
          {working && <ConfidenceLabel sampleSize={working.sample} quietWhenStrong />}
        </header>
        {working ? (
          <>
            <p className="text-sm font-bold">{working.sentence}</p>
            <div className="flex flex-wrap gap-x-8 gap-y-3">
              {working.figures.map((f) => (
                <Figure key={f.label} label={f.label} value={f.value} />
              ))}
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            No habit stands out yet. Patterns in when you hand work in, busy weeks and your journal show up here once
            one has at least {CONFIDENCE_THRESHOLDS.low} graded scores, with {DRIVER_MIN_GROUP} on each side of the
            comparison.
          </p>
        )}
      </article>
    </section>
  );
}

/** The Overview boxes that are not part of the headline strip; they move to Planner in Stage 7. */
export async function OverviewExtras({ semesterId }: { semesterId: string | undefined }) {
  const ctx = await getStatisticsContext(semesterId);
  const now = new Date();
  const scored = { timeZone: ctx.timeZone, semesterStart: ctx.semesterStart };
  const worth = stillWorthMost(ctx.courses, scored, now);
  const headed = whereHeaded(ctx.courses, ctx.scaleRows, scored);
  return (
    <section aria-label="Summary" className="grid gap-4 md:grid-cols-2">
      <WorthMostBox worth={worth} timeZone={ctx.timeZone} />
      <HeadedBox headed={headed} />
    </section>
  );
}

export function HeadlineSkeleton({ boxes = 4 }: { boxes?: number }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: boxes }, (_, i) => (
        <StatBoxSkeleton key={i} />
      ))}
    </div>
  );
}
