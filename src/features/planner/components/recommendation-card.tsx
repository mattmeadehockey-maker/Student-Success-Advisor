import Link from "next/link";
import { CourseDot } from "@/shared/components/course-chip";
import { ConfidenceLabel } from "@/shared/components/confidence-label";
import { cardState, chipLabel, SOURCE_LABEL } from "@/features/planner/plan-advice/labels";
import type { FeedbackState } from "@/features/planner/plan-advice/store";
import type { Candidate } from "@/features/planner/plan-advice/types";
import { cn } from "@/shared/lib/utils";
import { RecommendationActions } from "./recommendation-actions";

/**
 * One recommendation: the action in bold, a date chip, why (with the number), the expected payoff, how much
 * data is behind it, where the data came from, a link to the statistic, and Done / Not useful / Add to my tasks.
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
  return (
    <article
      aria-label={card.text}
      className={cn("flex flex-col gap-2 rounded-md border bg-card p-4", state !== "open" && "opacity-70")}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 flex-1 basis-60 text-sm leading-snug font-bold">
          {courseColor && <CourseDot color={courseColor} className="mr-2 align-middle" />}
          {card.text}
        </p>
        {chip && (
          <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-xs font-bold whitespace-nowrap">
            {chip}
          </span>
        )}
      </div>
      <p className="text-sm text-muted-foreground">{card.why}</p>
      <p className="text-sm">
        <span className="font-medium">Expected payoff:</span> {card.payoff.label}
      </p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {card.early ? (
          <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold whitespace-nowrap text-amber-800 dark:bg-amber-500/15 dark:text-amber-400">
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

/** A list of cards, or one line saying why there are none. */
export function RecommendationList({
  cards,
  marks,
  courses,
  today,
  empty,
}: {
  cards: Candidate[];
  marks: Record<string, FeedbackState>;
  courses: { id: string; code: string; color: string }[];
  today: string;
  empty: string;
}) {
  if (cards.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  const colors = new Map(courses.map((c) => [c.id, c.color]));
  return (
    <ul className="grid gap-3">
      {cards.map((c) => (
        <li key={c.key}>
          <RecommendationCard
            card={c}
            mark={marks[c.key]}
            courses={courses}
            today={today}
            courseColor={c.courseId ? (colors.get(c.courseId) ?? null) : null}
          />
        </li>
      ))}
    </ul>
  );
}
