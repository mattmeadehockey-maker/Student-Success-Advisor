/**
 * Canvas sync: fetch → reconcile → apply, per linked course.
 *
 * The API (token) is used when configured; the calendar feed fills in for
 * linked courses the API didn't cover (or when there is no token). Every
 * Canvas course seen is recorded in canvas_courses so Settings can offer to
 * link it. Errors are recorded per source in sync_state with safe messages.
 *
 * Takes the db and fetch as arguments so it can be tested without a server.
 */

import { and, eq, inArray, isNull } from "drizzle-orm";
import { instantInTz, isValidYmd, ymdInTz } from "@/shared/lib/dates";
import type { Db } from "@/shared/db/connection";
import {
  assignments,
  canvasCourses,
  courses,
  gradeRules,
  gradingCategories,
  reviewItems,
  students,
  syllabusDocs,
  syncState,
} from "@/shared/db/schema";
import { createCanvasClient } from "./client";
import { fetchIcsFeed, parseIcs, type IcsEvent } from "./ics";
import {
  reconcileCourse,
  remoteFromApi,
  remoteFromIcs,
  type LocalCourse,
  type RemoteCourse,
  type SyncPlan,
} from "./reconcile";
import type { CanvasCourse } from "./types";
import { CanvasError } from "@/features/data/canvas/errors";
import { platformName, platformOf, type PlatformId } from "./platforms";
import { courseSnapshot, scorePostedNotification } from "@/features/notifications/score-posted";
import { saveEventNotification } from "@/features/notifications/store";
import type { DueNotification } from "@/features/notifications/due";

export interface CanvasConfig {
  baseUrl?: string;
  token?: string;
  icsUrl?: string;
  /** Which course site the feed comes from; missing means Canvas. */
  platform?: PlatformId;
}

export interface SyncResult {
  ok: boolean;
  coursesSynced: number;
  added: number;
  updated: number;
  conflicts: number;
  skipped: number;
  /** Canvas courses not yet linked or ignored. */
  unlinked: number;
  errors: string[];
}

const SAFE_FALLBACK = "Sync failed unexpectedly. Try again.";
const safeMessage = (e: unknown) => (e instanceof CanvasError ? e.message : SAFE_FALLBACK);

export function canvasConfigured(cfg: CanvasConfig): { api: boolean; ics: boolean } {
  return { api: !!(cfg.baseUrl && cfg.token), ics: !!cfg.icsUrl };
}

// ---------------------------------------------------------------------------

/** A course as the reconciler reads it (also used by one-off imports). */
export function loadLocalCourse(db: Db, courseId: string): LocalCourse | null {
  const c = db.query.courses
    .findFirst({ where: eq(courses.id, courseId), with: { categories: true, assignments: true, gradeRules: true } })
    .sync();
  if (!c) return null;
  return {
    id: c.id,
    gradingMode: c.gradingMode,
    categories: c.categories.map((x) => ({
      id: x.id,
      name: x.name,
      weight: x.weight,
      dropLowest: x.dropLowest,
      canvasGroupId: x.canvasGroupId,
      canvasSnapshot: x.canvasSnapshot,
    })),
    assignments: c.assignments.map((a) => ({
      id: a.id,
      title: a.title,
      categoryId: a.categoryId,
      dueAt: a.dueAt,
      pointsPossible: a.pointsPossible,
      score: a.score,
      status: a.status,
      neverDrop: a.neverDrop,
      canvasAssignmentId: a.canvasAssignmentId,
      canvasSnapshot: a.canvasSnapshot,
      detail: {
        submittedAt: a.submittedAt,
        secondsLate: a.secondsLate,
        pointsDeducted: a.pointsDeducted,
        classMin: a.classMin,
        classQ1: a.classQ1,
        classMedian: a.classMedian,
        classQ3: a.classQ3,
        classMax: a.classMax,
        classMean: a.classMean,
      },
    })),
    ruleDescriptions: c.gradeRules.map((r) => r.description),
    // A confirmed syllabus, or categories the student made by hand, decide the breakdown; Canvas only supplies scores.
    syllabusGoverned:
      !!db
        .select({ id: syllabusDocs.id })
        .from(syllabusDocs)
        .where(and(eq(syllabusDocs.courseId, courseId), eq(syllabusDocs.status, "confirmed")))
        .get() || c.categories.some((cat) => !cat.canvasGroupId),
  };
}

/** Writes one course's plan in a transaction. */
export function applyPlan(db: Db, studentId: string, courseId: string, plan: SyncPlan, now: Date): void {
  db.transaction((tx) => {
    const newCategoryId = new Map<string, string>();
    for (const c of plan.categoryInserts) {
      const id = tx
        .insert(gradingCategories)
        .values({
          courseId,
          name: c.name,
          weight: c.weight,
          dropLowest: c.dropLowest,
          position: c.position,
          canvasGroupId: c.canvasGroupId,
          canvasSnapshot: c.canvasSnapshot,
        })
        .returning({ id: gradingCategories.id })
        .get().id;
      newCategoryId.set(c.canvasGroupId, id);
    }
    for (const u of plan.categoryUpdates) {
      tx.update(gradingCategories)
        .set(u.set)
        .where(and(eq(gradingCategories.id, u.id), eq(gradingCategories.courseId, courseId)))
        .run();
    }

    if (plan.assignmentInserts.length) {
      tx.insert(assignments)
        .values(
          plan.assignmentInserts.map((a) => ({
            courseId,
            categoryId:
              a.categoryId ?? (a.categoryCanvasGroupId ? (newCategoryId.get(a.categoryCanvasGroupId) ?? null) : null),
            title: a.title,
            dueAt: a.dueAt,
            pointsPossible: a.pointsPossible,
            score: a.score,
            status: a.status,
            gradedAt: a.gradedAt,
            neverDrop: a.neverDrop,
            source: a.source,
            canvasAssignmentId: a.canvasAssignmentId,
            canvasSnapshot: a.canvasSnapshot,
            submittedAt: a.submittedAt ?? null,
            secondsLate: a.secondsLate ?? null,
            pointsDeducted: a.pointsDeducted ?? null,
            classMin: a.classMin ?? null,
            classQ1: a.classQ1 ?? null,
            classMedian: a.classMedian ?? null,
            classQ3: a.classQ3 ?? null,
            classMax: a.classMax ?? null,
            classMean: a.classMean ?? null,
          })),
        )
        .run();
    }
    for (const u of plan.assignmentUpdates) {
      const { categoryCanvasGroupId, ...set } = u.set;
      const values = categoryCanvasGroupId
        ? { ...set, categoryId: newCategoryId.get(categoryCanvasGroupId) ?? null }
        : set;
      tx.update(assignments)
        .set(values)
        .where(and(eq(assignments.id, u.id), eq(assignments.courseId, courseId)))
        .run();
    }

    if (plan.rulesToAdd.length) {
      tx.insert(gradeRules)
        .values(plan.rulesToAdd.map((description) => ({ courseId, description, source: "canvas" as const })))
        .run();
    }

    // Review items: one open item per target; refresh it if Canvas changed again.
    for (const r of plan.reviews) {
      const open = tx
        .select({ id: reviewItems.id })
        .from(reviewItems)
        .where(
          and(
            eq(reviewItems.studentId, studentId),
            eq(reviewItems.targetKey, r.targetKey),
            isNull(reviewItems.resolvedAt),
          ),
        )
        .get();
      if (open) {
        tx.update(reviewItems)
          .set({ message: r.message, payload: r.payload, kind: r.kind })
          .where(eq(reviewItems.id, open.id))
          .run();
      } else {
        tx.insert(reviewItems)
          .values({ studentId, courseId, kind: r.kind, message: r.message, payload: r.payload, targetKey: r.targetKey })
          .run();
      }
    }
    // Targets now in agreement close their open items.
    if (plan.clearedTargets.length) {
      tx.update(reviewItems)
        .set({ resolvedAt: now })
        .where(
          and(
            eq(reviewItems.studentId, studentId),
            inArray(reviewItems.targetKey, plan.clearedTargets),
            isNull(reviewItems.resolvedAt),
          ),
        )
        .run();
    }

    const courseSet: Partial<typeof courses.$inferInsert> = {};
    if (plan.course.gradingMode) courseSet.gradingMode = plan.course.gradingMode;
    if (plan.course.canvasCurrentScore !== undefined) {
      courseSet.canvasCurrentScore = plan.course.canvasCurrentScore;
      courseSet.canvasScoreSyncedAt = now;
    }
    if (Object.keys(courseSet).length) tx.update(courses).set(courseSet).where(eq(courses.id, courseId)).run();
  });
}

function recordSeen(
  db: Db,
  studentId: string,
  seen: {
    canvasCourseId: string;
    name: string;
    courseCode: string | null;
    termName: string | null;
    startDate: string | null;
  }[],
  now: Date,
) {
  for (const s of seen) {
    db.insert(canvasCourses)
      .values({ studentId, ...s, lastSeenAt: now })
      .onConflictDoUpdate({
        target: [canvasCourses.studentId, canvasCourses.canvasCourseId],
        set: { name: s.name, courseCode: s.courseCode, termName: s.termName, startDate: s.startDate, lastSeenAt: now },
      })
      .run();
  }
}

/** Calendar-feed courses only know their id and the bracket label; don't overwrite richer API names. */
function recordSeenFromIcs(db: Db, studentId: string, events: IcsEvent[], now: Date) {
  const labels = new Map<string, string>();
  for (const e of events)
    if (e.canvasCourseId && e.contextLabel && !labels.has(e.canvasCourseId))
      labels.set(e.canvasCourseId, e.contextLabel);
  for (const [canvasCourseId, label] of labels) {
    db.insert(canvasCourses)
      .values({ studentId, canvasCourseId, name: label, courseCode: label, lastSeenAt: now })
      .onConflictDoUpdate({ target: [canvasCourses.studentId, canvasCourses.canvasCourseId], set: { lastSeenAt: now } })
      .run();
  }
}

function recordState(db: Db, studentId: string, source: "canvas" | "ics", error: string | null, now: Date) {
  db.insert(syncState)
    .values({ studentId, source, lastSyncedAt: error ? null : now, lastError: error })
    .onConflictDoUpdate({
      target: [syncState.studentId, syncState.source],
      set: error ? { lastError: error } : { lastSyncedAt: now, lastError: null },
    })
    .run();
}

function startDateOf(c: CanvasCourse, tz: string): string | null {
  const iso = c.start_at ?? c.term?.start_at ?? null;
  if (!iso) return null;
  const ymd = ymdInTz(new Date(iso), tz);
  return isValidYmd(ymd) ? ymd : null;
}

// ---------------------------------------------------------------------------

function studentTurnedOff(db: Db, studentId: string, kind: string): boolean {
  const row = db.select({ off: students.notificationsOff }).from(students).where(eq(students.id, studentId)).get();
  return (row?.off ?? []).includes(kind);
}

export async function syncCanvas(
  db: Db,
  input: {
    studentId: string;
    timezone: string;
    config: CanvasConfig;
    fetch?: typeof fetch;
    now?: Date;
    onlyCourseId?: string;
    /** Called when a "score posted" notification is newly saved (the caller may push it to phones). */
    onPosted?: (n: DueNotification) => void;
  },
): Promise<SyncResult> {
  const { studentId, timezone: tz, config } = input;
  const now = input.now ?? new Date();
  const result: SyncResult = {
    ok: true,
    coursesSynced: 0,
    added: 0,
    updated: 0,
    conflicts: 0,
    skipped: 0,
    unlinked: 0,
    errors: [],
  };
  const configured = canvasConfigured(config);
  if (!configured.api && !configured.ics) {
    return {
      ...result,
      ok: false,
      errors: ["Your course site isn't connected yet. Paste your calendar feed link in Settings → Canvas & sync."],
    };
  }

  const linked = db
    .select({ id: courses.id, canvasCourseId: courses.canvasCourseId })
    .from(courses)
    .where(eq(courses.studentId, studentId))
    .all()
    .filter((c): c is { id: string; canvasCourseId: string } => !!c.canvasCourseId)
    .filter((c) => !input.onlyCourseId || c.id === input.onlyCourseId);
  const done = new Set<string>();

  const applyRemote = (courseId: string, remote: RemoteCourse) => {
    const local = loadLocalCourse(db, courseId);
    if (!local) return;
    const plan = reconcileCourse(local, remote, { timezone: tz, now });
    const before = courseSnapshot(db, courseId);
    applyPlan(db, studentId, courseId, plan, now);
    // New scores leave one notification for the course saying what they did to the grade (unless turned off).
    const posted = scorePostedNotification(before, courseSnapshot(db, courseId), now);
    if (posted && !studentTurnedOff(db, studentId, posted.kind) && saveEventNotification(db, studentId, posted, now))
      input.onPosted?.(posted);
    result.coursesSynced++;
    result.added += plan.stats.added;
    result.updated += plan.stats.updated;
    result.conflicts += plan.stats.conflicts;
    result.skipped += plan.stats.skipped;
    done.add(courseId);
  };

  if (configured.api) {
    try {
      const client = createCanvasClient({ baseUrl: config.baseUrl!, token: config.token!, fetch: input.fetch });
      const remoteCourses = await client.listCourses();
      recordSeen(
        db,
        studentId,
        remoteCourses.map((c) => ({
          canvasCourseId: c.id,
          name: c.name!,
          courseCode: c.course_code,
          termName: c.term?.name ?? null,
          startDate: startDateOf(c, tz),
        })),
        now,
      );
      const byId = new Map(remoteCourses.map((c) => [c.id, c]));
      for (const l of linked) {
        const rc = byId.get(l.canvasCourseId);
        if (!rc) continue;
        applyRemote(l.id, remoteFromApi(await client.courseData(rc)));
      }
      recordState(db, studentId, "canvas", null, now);
    } catch (e) {
      const msg = safeMessage(e);
      result.errors.push(msg);
      recordState(db, studentId, "canvas", msg, now);
    }
  }

  if (configured.ics) {
    try {
      const platform = platformOf(config.platform);
      const events = parseIcs(await fetchIcsFeed(config.icsUrl!, input.fetch, platformName(platform)), tz, {
        generic: platform !== "canvas",
      });
      recordSeenFromIcs(db, studentId, events, now);
      const dayEnd = (ymd: string) => instantInTz(ymd, "23:59", tz);
      for (const l of linked) {
        if (done.has(l.id)) continue;
        applyRemote(l.id, remoteFromIcs(events, l.canvasCourseId, dayEnd));
      }
      recordState(db, studentId, "ics", null, now);
    } catch (e) {
      const msg = safeMessage(e);
      result.errors.push(msg);
      recordState(db, studentId, "ics", msg, now);
    }
  }

  const linkedIds = new Set(
    db
      .select({ c: courses.canvasCourseId })
      .from(courses)
      .where(eq(courses.studentId, studentId))
      .all()
      .map((r) => r.c),
  );
  result.unlinked = db
    .select({ id: canvasCourses.canvasCourseId, ignored: canvasCourses.ignored })
    .from(canvasCourses)
    .where(eq(canvasCourses.studentId, studentId))
    .all()
    .filter((c) => !c.ignored && !linkedIds.has(c.id)).length;
  result.ok = result.errors.length === 0;
  return result;
}
