import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { CourseDot } from "@/shared/components/course-chip";
import { ConfidenceLabel } from "@/shared/components/confidence-label";
import { cardState, chipLabel, SOURCE_LABEL } from "@/features/planner/plan-advice/labels";
import type { FeedbackState } from "@/features/planner/plan-advice/store";
import type { Candidate } from "@/features/planner/plan-advice/types";
import { cn } from "@/shared/lib/utils";
import { RecommendationActions } from "./recommendation-actions";

/**
 * One recommendation as a compact row: the action and its date chip, why and the payoff in two short lines, the
 * buttons, and a "Why this?" disclosure with the data behind it (confidence, source, link to the statistic).
 */
export function RecommendationCard({
  card,
  mark,
  courses,
  today,
  courseColor,
}: {
  card: Candidate;
  mark: FeedbackState | undefined;
  courses: { id: string; code: string; color: string }[];
  today: string;
  courseColor: string | null;
}) {
  const state = cardState(mark);
  const chip = chipLabel(card, today);
  // An answered card shrinks to one line so it stops taking room from the ones still open.
  if (state !== "open") {
    return (
      <article
        aria-label={card.text}
        className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-1.5"
      >
        <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground" title={card.text}>
          {courseColor && <CourseDot color={courseColor} className="mr-2 align-middle" />}
          {card.text}
        </p>
        <RecommendationActions
          recommendationKey={card.key}
          state={state}
          task={card.task}
          courses={courses}
          today={today}
        />
      </article>
    );
  }
  return (
    <article
      aria-label={card.text}
      className={cn("rounded-md border bg-card px-3 py-2", state !== "open" && "opacity-70")}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 flex-1 text-sm leading-snug font-bold">
          {courseColor && <CourseDot color={courseColor} className="mr-2 align-middle" />}
          {card.text}
        </p>
        {chip && (
          <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-xs font-bold whitespace-nowrap">
            {chip}
          </span>
        )}
      </div>
      <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground" title={card.why}>
        {card.why} <span className="font-medium text-foreground">Payoff: {card.payoff.label}</span>
      </p>
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
        <details className="group text-xs text-muted-foreground">
          <summary className="flex cursor-pointer list-none items-center gap-1 hover:text-foreground [&::-webkit-details-marker]:hidden">
            Why this?
            <ChevronDown className="size-3 transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            {card.early ? (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-500/15 dark:text-amber-400">
                Limited data
              </span>
            ) : (
              card.sample > 0 && <ConfidenceLabel sampleSize={card.sample} limitedFloor />
            )}
            <span>{SOURCE_LABEL[card.source]}</span>
            <Link href={card.link.href} className="underline-offset-4 hover:text-foreground hover:underline">
              See the stat
            </Link>
          </div>
        </details>
        <RecommendationActions
          recommendationKey={card.key}
          state={state}
          task={card.task}
          courses={courses}
          today={today}
        />
      </div>
    </article>
  );
}

const SHOWN = 3;

/** The top three cards, a "Show N more" for the rest, or one line saying why there are none. */
export function RecommendationList({
  cards,
  marks,
  courses,
  today,
  empty,
  shown = SHOWN,
}: {
  cards: Candidate[];
  marks: Record<string, FeedbackState>;
  courses: { id: string; code: string; color: string }[];
  today: string;
  empty: string;
  shown?: number;
}) {
  if (cards.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  const colors = new Map(courses.map((c) => [c.id, c.color]));
  const row = (c: Candidate) => (
    <li key={c.key}>
      <RecommendationCard
        card={c}
        mark={marks[c.key]}
        courses={courses}
        today={today}
        courseColor={c.courseId ? (colors.get(c.courseId) ?? null) : null}
      />
    </li>
  );
  const rest = cards.slice(shown);
  return (
    <div className="grid gap-2">
      <ul className="grid gap-2">{cards.slice(0, shown).map(row)}</ul>
      {rest.length > 0 && (
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center gap-1 text-xs font-medium text-primary [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">Show {rest.length} more</span>
            <span className="hidden group-open:inline">Show fewer</span>
            <ChevronDown className="size-3 transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <ul className="mt-2 grid gap-2">{rest.map(row)}</ul>
        </details>
      )}
    </div>
  );
}
