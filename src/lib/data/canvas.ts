import "server-only";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { connection } from "next/server";
import { suggestLink } from "@/lib/canvas/links";
import { choicesFor, type ReviewChoice } from "@/lib/canvas/review";
import { db } from "@/lib/db/client";
import { canvasCourses, courses, reviewItems, syncState } from "@/lib/db/schema";
import { integrationStatus } from "@/lib/env";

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
  localCourses: { id: string; code: string; name: string; canvasCourseId: string | null }[];
  openReviews: number;
}

export async function getCanvasSettings(studentId: string): Promise<CanvasSettingsView> {
  await connection();
  const status = integrationStatus();
  const configured = {
    api: status.canvasBaseUrl === "ok" && status.canvasToken === "ok",
    ics: status.icsFeed === "ok",
  };
  const states = db.select().from(syncState).where(eq(syncState.studentId, studentId)).all();
  const sources = (
    [
      ["canvas", "Canvas API", configured.api],
      ["ics", "Calendar feed", configured.ics],
    ] as const
  )
    .filter(([, , on]) => on)
    .map(([source, label]) => {
      const s = states.find((x) => x.source === source);
      return { source, label, lastSyncedAt: s?.lastSyncedAt ?? null, lastError: s?.lastError ?? null };
    });

  const localCourses = db
    .select({ id: courses.id, code: courses.code, name: courses.name, canvasCourseId: courses.canvasCourseId })
    .from(courses)
    .where(eq(courses.studentId, studentId))
    .orderBy(asc(courses.code))
    .all();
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
      suggestion: linkedTo || c.ignored ? null : suggestLink(c, localCourses),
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
  course: { id: string; code: string; color: string } | null;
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
    course: r.courseId ? { id: r.courseId, code: r.code!, color: r.color! } : null,
    choices: choicesFor(r.kind),
  }));
}
