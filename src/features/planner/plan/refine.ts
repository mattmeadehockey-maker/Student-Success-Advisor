/**
 * Swaps template steps for Claude's on big items that haven't been started:
 * ask once per item, store the steps, replan. Takes the db and client as
 * arguments so it can be tested without a server.
 */

import { daysBetween, formatDay } from "@/shared/lib/dates";
import type { Db } from "@/shared/db/connection";
import { subtaskPlans } from "@/shared/db/schema";
import { itemsNeedingSuggestions, replan } from "./replan";
import { suggestSubtasks, SUGGEST_BATCH, type SuggestItem } from "./suggest";
import type { MessagesClient } from "@/features/courses/syllabus/extract";

export async function refineWithClaude(
  db: Db,
  studentId: string,
  deps: { client: MessagesClient; model: string },
  now: Date = new Date(),
): Promise<{ asked: number; stored: number }> {
  const { today, items } = itemsNeedingSuggestions(db, studentId, now, SUGGEST_BATCH);
  if (items.length === 0) return { asked: 0, stored: 0 };

  const request: SuggestItem[] = items.map((i) => ({
    assignmentId: i.assignment.id,
    course: `${i.course.ref.code} (${i.course.name})`,
    title: i.assignment.title,
    category: i.assignment.categoryId ? (i.course.categoryName.get(i.assignment.categoryId) ?? null) : null,
    dueLabel: formatDay(i.dueDay),
    daysUntilDue: Math.max(0, daysBetween(today, i.dueDay)),
    pointsPossible: i.assignment.pointsPossible,
    shareOfFinal: i.shareOfFinal,
    hours: Math.round(i.hours * 10) / 10,
  }));
  const steps = await suggestSubtasks(request, deps);

  db.transaction((tx) => {
    for (const [assignmentId, s] of steps) {
      tx.insert(subtaskPlans).values({ assignmentId, steps: s, model: deps.model }).onConflictDoNothing().run();
    }
  });
  if (steps.size) replan(db, studentId, now);
  return { asked: items.length, stored: steps.size };
}
