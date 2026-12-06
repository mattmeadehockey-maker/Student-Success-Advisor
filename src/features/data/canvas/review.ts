/**
 * Resolving "Needs review" items. Each choice also updates the Canvas
 * snapshot, so the same disagreement isn't raised again unless Canvas
 * changes the value once more.
 */

import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { assignments, gradingCategories, reviewItems, type AssignmentCanvasSnapshot } from "@/shared/db/schema";
import type { ReviewPayload } from "./reconcile";

export const REVIEW_CHOICES = ["canvas", "mine", "delete", "keep"] as const;
export type ReviewChoice = (typeof REVIEW_CHOICES)[number];

/** The buttons each kind of item offers. */
export function choicesFor(kind: string): ReviewChoice[] {
  return kind === "removed" ? ["delete", "keep"] : ["canvas", "mine"];
}

export function resolveReviewItem(
  db: Db,
  input: { studentId: string; reviewId: string; choice: ReviewChoice; now?: Date },
): boolean {
  const now = input.now ?? new Date();
  const item = db
    .select()
    .from(reviewItems)
    .where(
      and(
        eq(reviewItems.id, input.reviewId),
        eq(reviewItems.studentId, input.studentId),
        isNull(reviewItems.resolvedAt),
      ),
    )
    .get();
  if (!item || !item.courseId || !choicesFor(item.kind).includes(input.choice)) return false;
  const p = item.payload as ReviewPayload;
  const courseId = item.courseId;

  db.transaction((tx) => {
    const assignmentWhere = (id: string) => and(eq(assignments.id, id), eq(assignments.courseId, courseId));
    const snapshotOf = (id: string): AssignmentCanvasSnapshot | null =>
      tx.select({ s: assignments.canvasSnapshot }).from(assignments).where(assignmentWhere(id)).get()?.s ?? null;
    const withSnap = (id: string, patch: Partial<AssignmentCanvasSnapshot>): AssignmentCanvasSnapshot => ({
      dueAt: null,
      pointsPossible: null,
      score: null,
      status: null,
      ...snapshotOf(id),
      ...patch,
    });
    const useCanvas = input.choice === "canvas";

    switch (p.kind) {
      case "due": {
        const snap = withSnap(p.assignmentId, { dueAt: p.canvas });
        tx.update(assignments)
          .set(
            useCanvas
              ? { dueAt: p.canvas == null ? null : new Date(p.canvas), canvasSnapshot: snap }
              : { canvasSnapshot: snap },
          )
          .where(assignmentWhere(p.assignmentId))
          .run();
        break;
      }
      case "points": {
        const snap = withSnap(p.assignmentId, { pointsPossible: p.canvas });
        tx.update(assignments)
          .set(useCanvas ? { pointsPossible: p.canvas, canvasSnapshot: snap } : { canvasSnapshot: snap })
          .where(assignmentWhere(p.assignmentId))
          .run();
        break;
      }
      case "score": {
        const snap = withSnap(p.assignmentId, { score: p.canvas.score, status: p.canvas.status });
        const gradedAt = p.canvas.score != null ? new Date(p.canvas.gradedAt ?? now.getTime()) : null;
        tx.update(assignments)
          .set(
            useCanvas
              ? { score: p.canvas.score, status: p.canvas.status, gradedAt, canvasSnapshot: snap }
              : { canvasSnapshot: snap },
          )
          .where(assignmentWhere(p.assignmentId))
          .run();
        break;
      }
      case "category": {
        tx.update(gradingCategories)
          .set(
            useCanvas
              ? { weight: p.canvas.weight, dropLowest: p.canvas.dropLowest, canvasSnapshot: p.canvas }
              : { canvasSnapshot: p.canvas },
          )
          .where(and(eq(gradingCategories.id, p.categoryId), eq(gradingCategories.courseId, courseId)))
          .run();
        break;
      }
      case "removed": {
        if (input.choice === "delete") tx.delete(assignments).where(assignmentWhere(p.assignmentId)).run();
        else
          tx.update(assignments)
            .set({ canvasAssignmentId: null, canvasSnapshot: null })
            .where(assignmentWhere(p.assignmentId))
            .run();
        break;
      }
    }
    tx.update(reviewItems).set({ resolvedAt: now }).where(eq(reviewItems.id, item.id)).run();
  });
  return true;
}
