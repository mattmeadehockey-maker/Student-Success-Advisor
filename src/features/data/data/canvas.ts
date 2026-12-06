import { courseLabel, withCourseLabel } from "@/shared/lib/course-name";
import "server-only";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { connection } from "next/server";
import { canvasConnectionStatus } from "@/features/data/canvas/config";
import { suggestLink } from "@/features/data/canvas/links";
import { choicesFor, type ReviewChoice } from "@/features/data/canvas/review";
import { db } from "@/shared/db/client";
import { canvasCourses, courses, reviewItems, syncState } from "@/shared/db/schema";

export interface CanvasCourseOption {
  canvasCourseId: string;
  name: string;
  courseCode: string | null;
  termName: string | null;
  ignored: boolean;
  /** Local course id this Canvas course is linked to. */
  linkedTo: string | null;
  /** Suggested local course for an unlinked one. */
  suggestion: string | null;
}

export interface CanvasSettingsView {
  configured: { api: boolean; ics: boolean };
  sources: { source: "canvas" | "ics"; label: string; lastSyncedAt: Date | null; lastError: string | null }[];
  canvasCourses: CanvasCourseOption[];
  localCourses: { id: string; code: string; officialCode: string; name: string; canvasCourseId: string | null }[];
  openReviews: number;
}

export async function getCanvasSettings(studentId: string): Promise<CanvasSettingsView> {
  await connection();
  const status = canvasConnectionStatus(studentId);
  const configured = { api: !!status.siteHost && status.tokenSet, ics: status.feedSet };
  const states = db.select().from(syncState).where(eq(syncState.studentId, studentId)).all();
  const sources = (
    [
      ["canvas", "Grades (Canvas token)", configured.api],
      ["ics", "Due dates (calendar feed)", configured.ics],
    ] as const
  )
    .filter(([, , on]) => on)
    .map(([source, label]) => {
      const s = states.find((x) => x.source === source);
      return { source, label, lastSyncedAt: s?.lastSyncedAt ?? null, lastError: s?.lastError ?? null };
    });

  // Matching Canvas courses to ours always uses the official code (`official`); the display name is only for showing.
  const official = db
    .select({
      id: courses.id,
      code: courses.code,
      displayName: courses.displayName,
      name: courses.name,
      canvasCourseId: courses.canvasCourseId,
    })
    .from(courses)
    .where(eq(courses.studentId, studentId))
    .orderBy(asc(courses.code))
    .all();
  const localCourses = official.map(withCourseLabel);
  const remote = db
    .select()
    .from(canvasCourses)
    .where(eq(canvasCourses.studentId, studentId))
    .orderBy(asc(canvasCourses.name))
    .all();
  const options = remote.map((c) => {
    const linkedTo = localCourses.find((l) => l.canvasCourseId === c.canvasCourseId)?.id ?? null;
    return {
      canvasCourseId: c.canvasCourseId,
      name: c.name,
      courseCode: c.courseCode,
      termName: c.termName,
      ignored: c.ignored,
      linkedTo,
      suggestion: linkedTo || c.ignored ? null : suggestLink(c, official),
    };
  });
  // Unlinked, not-ignored first: those need a decision.
  options.sort((a, b) => Number(!!a.linkedTo || a.ignored) - Number(!!b.linkedTo || b.ignored));

  const openReviews = db
    .select({ id: reviewItems.id })
    .from(reviewItems)
    .where(and(eq(reviewItems.studentId, studentId), isNull(reviewItems.resolvedAt)))
    .all().length;

  return { configured, sources, canvasCourses: options, localCourses, openReviews };
}

export interface ReviewView {
  id: string;
  kind: string;
  message: string;
  course: { id: string; code: string; officialCode: string; color: string } | null;
  choices: ReviewChoice[];
}

export async function getOpenReviews(studentId: string): Promise<ReviewView[]> {
  await connection();
  const rows = db
    .select({
      id: reviewItems.id,
      kind: reviewItems.kind,
      message: reviewItems.message,
      courseId: courses.id,
      code: courses.code,
      displayName: courses.displayName,
      color: courses.color,
    })
    .from(reviewItems)
    .leftJoin(courses, eq(reviewItems.courseId, courses.id))
    .where(and(eq(reviewItems.studentId, studentId), isNull(reviewItems.resolvedAt)))
    .orderBy(asc(courses.code), desc(reviewItems.createdAt))
    .all();
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    message: r.message,
    course: r.courseId
      ? {
          id: r.courseId,
          code: courseLabel({ code: r.code!, displayName: r.displayName }),
          officialCode: r.code!,
          color: r.color!,
        }
      : null,
    choices: choicesFor(r.kind),
  }));
}
