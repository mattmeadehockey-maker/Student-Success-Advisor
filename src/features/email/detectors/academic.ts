/** About their classes: a big exam or assignment coming up, and a letter grade that moved. */

import { BIG_ITEM_SHARE } from "@/shared/config";
import { dayKeyIn } from "../compose";
import { renderDeadlineHeadsUp, renderGradeMoved, type LetterMove } from "../emails";
import type { Detector } from "../types";

const DAY = 24 * 60 * 60_000;

/** Something that counts for at least 10% (or any exam) is due within 48 hours and they haven't visited in 3+ days. */
export const deadlineDetector: Detector = (ctx) => {
  if (ctx.lastActiveAt && ctx.now.getTime() - ctx.lastActiveAt.getTime() < 3 * DAY) return [];
  const soon = ctx
    .data()
    .deadlines.filter(
      (d) =>
        d.dueAt.getTime() > ctx.now.getTime() &&
        d.dueAt.getTime() <= ctx.now.getTime() + 2 * DAY &&
        (d.exam || (d.share !== null && d.share >= BIG_ITEM_SHARE)),
    )
    .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())
    .slice(0, 3);
  if (soon.length === 0) return [];
  return [
    {
      kind: "deadline_heads_up",
      dedupeKey: `deadline_heads_up:${ctx.studentId}:${soon
        .map((d) => d.id)
        .sort()
        .join("+")}`,
      facts: soon.map((d) => `${d.course}: ${d.title}`),
      build: (b) => renderDeadlineHeadsUp(b, { items: soon, timeZone: ctx.timeZone }),
    },
  ];
};

/** A course's letter differs from the one at the previous daily refresh. */
export const gradeMovedDetector: Detector = (ctx) => {
  const { letters, prevLetters } = ctx.segment;
  if (!prevLetters) return [];
  const codes = new Map(ctx.data().courses.map((c) => [c.id, c.code]));
  const moves: LetterMove[] = [];
  for (const [courseId, now] of Object.entries(letters)) {
    const before = prevLetters[courseId];
    if (!before || !now.letter || !before.letter || now.letter === before.letter) continue;
    if (now.percent === null || before.percent === null) continue;
    const code = codes.get(courseId);
    if (code) moves.push({ courseId, code, from: before.letter, to: now.letter, up: now.percent > before.percent });
  }
  if (moves.length === 0) return [];
  return [
    {
      kind: "grade_moved",
      dedupeKey: `grade_moved:${ctx.studentId}:${moves
        .map((m) => `${m.courseId}:${m.to}`)
        .sort()
        .join("+")}:${dayKeyIn(ctx.now, ctx.timeZone)}`,
      facts: moves.map((m) => `${m.code} ${m.from} to ${m.to}`),
      build: (b) => renderGradeMoved(b, { moves }),
    },
  ];
};
