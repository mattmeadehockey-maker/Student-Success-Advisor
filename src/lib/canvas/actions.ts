"use server";

/**
 * Canvas server actions: sync now, auto-sync when stale, link a Canvas
 * course, and resolve a review item. Secrets are read server-side via
 * serverEnv() and never returned; results carry safe messages only.
 */

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/actions";
import { getCurrentStudent } from "@/lib/data/courses";
import { db } from "@/lib/db/client";
import { syncState, type Student } from "@/lib/db/schema";
import { serverEnv } from "@/lib/env";
import { setCanvasLink, type LinkTarget } from "./links";
import { REVIEW_CHOICES, resolveReviewItem } from "./review";
import { canvasConfigured, syncCanvas, type SyncResult } from "./sync";

/** Auto-sync runs when the last good sync is older than this. */
const STALE_MS = 6 * 60 * 60 * 1000;
/** …but not more often than this, so a failing Canvas isn't hit on every page view. */
const RETRY_MS = 15 * 60 * 1000;

const g = globalThis as unknown as { __canvasSync?: Promise<SyncResult> | null; __canvasLastAttempt?: number };

async function requireStudent(): Promise<Student> {
  const student = await getCurrentStudent();
  if (!student) throw new Error("No student found. Run `npm run db:fresh` (or `npm run db:seed` for demo data).");
  return student;
}

function canvasConfig() {
  const env = serverEnv();
  return { baseUrl: env.canvasBaseUrl, token: env.canvasToken, icsUrl: env.canvasIcsUrl };
}

/** One sync at a time per server process. */
function runSync(student: Student, onlyCourseId?: string): Promise<SyncResult> {
  if (g.__canvasSync) return g.__canvasSync;
  g.__canvasLastAttempt = Date.now();
  g.__canvasSync = syncCanvas(db, {
    studentId: student.id,
    timezone: student.timezone,
    config: canvasConfig(),
    onlyCourseId,
  }).finally(() => {
    g.__canvasSync = null;
  });
  return g.__canvasSync;
}

function describe(r: SyncResult): ActionResult {
  if (!r.ok && r.coursesSynced === 0) return { ok: false, message: r.errors.join(" ") };
  const parts = [`Synced ${r.coursesSynced} course${r.coursesSynced === 1 ? "" : "s"}`];
  if (r.added) parts.push(`${r.added} added`);
  if (r.updated) parts.push(`${r.updated} updated`);
  if (r.conflicts) parts.push(`${r.conflicts} to review`);
  if (r.unlinked) parts.push(`${r.unlinked} Canvas course${r.unlinked === 1 ? "" : "s"} not linked yet`);
  const msg = parts.join(", ") + ".";
  return r.ok ? { ok: true, message: msg } : { ok: false, message: `${msg} ${r.errors.join(" ")}` };
}

export async function syncNow(): Promise<ActionResult> {
  const student = await requireStudent();
  const result = describe(await runSync(student));
  refresh();
  return result;
}

/** Called on page load; syncs only when configured and stale. Returns whether it synced. */
export async function autoSyncIfStale(): Promise<{ synced: boolean }> {
  const student = await requireStudent();
  const cfg = canvasConfig();
  const on = canvasConfigured(cfg);
  if (!on.api && !on.ics) return { synced: false };
  if (g.__canvasLastAttempt && Date.now() - g.__canvasLastAttempt < RETRY_MS) return { synced: false };

  const rows = db.select().from(syncState).where(eq(syncState.studentId, student.id)).all();
  const sources = [on.api && "canvas", on.ics && "ics"].filter(Boolean) as ("canvas" | "ics")[];
  const oldest = Math.min(...sources.map((s) => rows.find((r) => r.source === s)?.lastSyncedAt?.getTime() ?? 0));
  if (Date.now() - oldest < STALE_MS) return { synced: false };

  await runSync(student);
  refresh();
  return { synced: true };
}

const linkSchema = z.object({
  canvasCourseId: z.string().min(1).max(40),
  target: z.union([z.enum(["new", "ignore", "none"]), z.string().min(1).max(64)]),
});

export async function linkCanvasCourse(canvasCourseId: string, target: string): Promise<ActionResult> {
  const student = await requireStudent();
  const parsed = linkSchema.safeParse({ canvasCourseId, target });
  if (!parsed.success) return { ok: false, message: "Invalid choice." };
  const t = parsed.data.target;
  const linkTarget: LinkTarget =
    t === "new" || t === "ignore" || t === "none" ? { kind: t } : { kind: "course", courseId: t };

  let courseId: string | null;
  try {
    courseId = setCanvasLink(db, {
      studentId: student.id,
      canvasCourseId: parsed.data.canvasCourseId,
      target: linkTarget,
    });
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Couldn't link that course." };
  }
  if (!courseId) {
    refresh();
    return { ok: true, message: linkTarget.kind === "ignore" ? "Ignored." : "Unlinked." };
  }
  const r = await runSync(student, courseId);
  refresh();
  const d = describe(r);
  return { ok: d.ok, message: `Linked. ${d.message}` };
}

const reviewSchema = z.object({ reviewId: z.string().min(1).max(64), choice: z.enum(REVIEW_CHOICES) });

export async function resolveReview(reviewId: string, choice: string): Promise<ActionResult> {
  const student = await requireStudent();
  const parsed = reviewSchema.safeParse({ reviewId, choice });
  if (!parsed.success) return { ok: false, message: "Invalid choice." };
  const ok = resolveReviewItem(db, { studentId: student.id, ...parsed.data });
  refresh();
  return ok ? { ok: true, message: "Resolved." } : { ok: false, message: "That item was already resolved." };
}
