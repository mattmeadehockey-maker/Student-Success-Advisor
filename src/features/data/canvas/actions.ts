"use server";

/**
 * Canvas server actions: sync now, auto-sync when stale, link a Canvas
 * course, and resolve a review item. A student's Canvas link and token are read server-side
 * (./config) and never returned; results carry safe messages only.
 */

import { eq } from "drizzle-orm";
import { recordUse } from "@/shared/usage/usage";
import { logHealth } from "@/shared/health/log";
import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/features/courses/actions";
import { getCurrentStudent, withDemoReadsAllowed } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { pushNew } from "@/features/notifications/push";
import { sendWebPush } from "@/features/notifications/push-send";
import { syncState, type Student } from "@/shared/db/schema";
import {
  saveCanvasConnection as storeCanvasConnection,
  type CanvasConnectionPatch,
} from "@/shared/integrations/canvas-store";
import { getSecretKey } from "@/shared/secrets/key";
import { resolveCanvasConfig } from "./config";
import { checkCanvasPaste, checkFeedPaste, siteOfFeed } from "./paste";
import { isPlatformId, platformName, platformOf } from "./platforms";
import { addFoundCourses, foundCourses, setCanvasLink, type FoundCourse, type LinkTarget } from "./links";
import { REVIEW_CHOICES, resolveReviewItem } from "./review";
import { canvasConfigured, syncCanvas, type SyncResult } from "./sync";
import { CANVAS_AUTO_SYNC_AFTER_MS, CANVAS_RETRY_MS } from "@/shared/config";

// One sync at a time, and one retry clock, per student (several students share a server).
const g = globalThis as unknown as {
  __canvasSyncs?: Map<string, Promise<SyncResult>>;
  __canvasLastAttempt?: Map<string, number>;
};
const syncs = (g.__canvasSyncs ??= new Map());
const lastAttempt = (g.__canvasLastAttempt ??= new Map());

async function requireStudent(): Promise<Student> {
  const student = await getCurrentStudent();
  if (!student) throw new Error("You're not signed in.");
  return student;
}

/** Runs a sync for the student, or joins the one already running for them. */
function runSync(student: Student, onlyCourseId?: string): Promise<SyncResult> {
  const running = syncs.get(student.id);
  if (running) return running;
  lastAttempt.set(student.id, Date.now());
  const run = syncCanvas(db, {
    studentId: student.id,
    timezone: student.timezone,
    config: resolveCanvasConfig(student.id).config,
    onlyCourseId,
    onPosted: (n) => void pushNew(db, student.id, [n], sendWebPush),
  })
    .then((r) => {
      logHealth(db, { kind: "sync", ok: r.ok, source: "canvas", detail: r.ok ? null : r.errors.join(" ") });
      return r;
    })
    .finally(() => {
      syncs.delete(student.id);
    });
  syncs.set(student.id, run);
  return run;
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
  recordUse(db, student.id, "canvas-sync");
  refresh();
  return result;
}

/** Called on page load; syncs only when configured and stale. Returns whether it synced. */
export async function autoSyncIfStale(): Promise<{ synced: boolean }> {
  // Runs by itself on every page; a demo student has no Canvas link, so it does nothing there.
  return withDemoReadsAllowed(syncIfStale);
}

async function syncIfStale(): Promise<{ synced: boolean }> {
  const student = await requireStudent();
  const on = canvasConfigured(resolveCanvasConfig(student.id).config);
  if (!on.api && !on.ics) return { synced: false };
  const tried = lastAttempt.get(student.id);
  if (tried && Date.now() - tried < CANVAS_RETRY_MS) return { synced: false };

  const rows = db.select().from(syncState).where(eq(syncState.studentId, student.id)).all();
  const sources = [on.api && "canvas", on.ics && "ics"].filter(Boolean) as ("canvas" | "ics")[];
  const oldest = Math.min(...sources.map((s) => rows.find((r) => r.source === s)?.lastSyncedAt?.getTime() ?? 0));
  if (Date.now() - oldest < CANVAS_AUTO_SYNC_AFTER_MS) return { synced: false };

  await runSync(student);
  refresh();
  return { synced: true };
}

function refreshEverywhere() {
  revalidatePath("/", "layout");
  refresh();
}

/**
 * Until a student saves a connection here, the first account runs on CANVAS_* from .env.local. The first
 * save copies those values in (encrypted) so changing one piece doesn't drop the others.
 */
function currentAsPatch(studentId: string): CanvasConnectionPatch {
  const { config, source } = resolveCanvasConfig(studentId);
  return source === "env"
    ? { baseUrl: config.baseUrl, token: config.token, icsUrl: config.icsUrl, platform: config.platform ?? "canvas" }
    : {};
}

const text = (fd: FormData, name: string) => {
  const v = fd.get(name);
  return typeof v === "string" ? v : "";
};

/**
 * Settings → School site: paste the calendar feed link, the Canvas address and/or an access token. Anything
 * left empty keeps what is saved. Saving connects and syncs right away, so a wrong link shows up at once.
 */
export interface SaveConnectionResult extends ActionResult {
  /** True once the pasted values are stored, even if the first sync then failed. */
  saved: boolean;
}

export async function saveCanvasConnection(
  _prev: SaveConnectionResult | null,
  formData: FormData,
): Promise<SaveConnectionResult> {
  const student = await requireStudent();
  const chosen = text(formData, "platform");
  const platform = isPlatformId(chosen) ? chosen : platformOf(resolveCanvasConfig(student.id).config.platform);

  // Canvas also takes an address and a token (for scores); every other site is just the feed link.
  if (platform !== "canvas") {
    const feed = text(formData, "feedUrl");
    const known = !!resolveCanvasConfig(student.id).config.icsUrl;
    if (!feed.trim() && !known) return { ok: false, saved: false, message: "Paste your calendar feed link first." };
    const checked = feed.trim() ? checkFeedPaste(feed) : null;
    if (checked && !checked.ok) return { ok: false, saved: false, message: checked.message };
    const patchOther: CanvasConnectionPatch = {
      ...currentAsPatch(student.id),
      platform,
      // Scores need Canvas's API; leave nothing behind from an earlier Canvas connection.
      token: null,
      baseUrl: null,
    };
    if (checked?.ok) patchOther.icsUrl = checked.feedUrl;
    storeCanvasConnection(db, student.id, getSecretKey(), patchOther);
    const resultOther = describe(await runSync(student));
    refreshEverywhere();
    return resultOther.ok
      ? { ok: true, saved: true, message: `Saved. ${resultOther.message}` }
      : {
          ok: false,
          saved: true,
          message: `Saved, but syncing didn't work: ${resultOther.message} Check the link you copied from ${platformName(platform)}.`,
        };
  }

  const check = checkCanvasPaste({
    links: [text(formData, "feedUrl"), text(formData, "siteUrl")],
    token: text(formData, "token"),
  });
  if (!check.ok) return { ok: false, saved: false, message: check.message };
  if (!check.siteUrl && !check.feedUrl && !check.token) {
    return { ok: false, saved: false, message: "Paste a calendar feed link, a Canvas address or a token first." };
  }

  const patch: CanvasConnectionPatch = { ...currentAsPatch(student.id), platform: "canvas" };
  if (check.feedUrl) patch.icsUrl = check.feedUrl;
  if (check.siteUrl) patch.baseUrl = check.siteUrl;
  if (check.token) patch.token = check.token;

  const saved = resolveCanvasConfig(student.id).config;
  // A Canvas key needs the site's address: the one pasted, the one saved, or the site of the calendar link.
  const feed = patch.icsUrl ?? saved.icsUrl;
  const site = patch.baseUrl ?? saved.baseUrl ?? (feed ? siteOfFeed(feed) : undefined);
  if (check.token && !site) {
    return {
      ok: false,
      saved: false,
      message:
        "Your Canvas key also needs your Canvas web address (like https://school.instructure.com), or paste your calendar link first.",
    };
  }
  // A token needs the site to talk to; a feed alone names its own site.
  if (site && (patch.token ?? saved.token)) patch.baseUrl = site;

  storeCanvasConnection(db, student.id, getSecretKey(), patch);
  const result = describe(await runSync(student));
  refreshEverywhere();
  return result.ok
    ? { ok: true, saved: true, message: `Saved. ${result.message}` }
    : { ok: false, saved: true, message: `Saved, but syncing didn't work: ${result.message}` };
}

const removeSchema = z.enum(["baseUrl", "token", "icsUrl", "all"]);

/** Takes one saved piece (or the whole connection) away. Local grades and courses are kept. */
export async function removeCanvasConnection(part: string): Promise<ActionResult> {
  const student = await requireStudent();
  const parsed = removeSchema.safeParse(part);
  if (!parsed.success) return { ok: false, message: "Invalid choice." };
  const patch: CanvasConnectionPatch = { ...currentAsPatch(student.id) };
  if (parsed.data === "all") {
    patch.baseUrl = null;
    patch.token = null;
    patch.icsUrl = null;
  } else {
    patch[parsed.data] = null;
  }
  storeCanvasConnection(db, student.id, getSecretKey(), patch);
  refreshEverywhere();
  return { ok: true, message: "Removed." };
}

const linkSchema = z.object({
  canvasCourseId: z.string().min(1).max(120),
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

const foundSchema = z.array(z.string().min(1).max(120)).max(60);

/** The courses the course site offered and the student hasn't added or set aside yet. */
export async function getFoundCourses(): Promise<FoundCourse[]> {
  const student = await requireStudent();
  return foundCourses(db, student.id);
}

/** "Add these courses": the ticked ones become courses, the rest are set aside. Then their due dates come in. */
export async function addFoundCoursesAction(keep: string[]): Promise<ActionResult> {
  const student = await requireStudent();
  const parsed = foundSchema.safeParse(keep);
  if (!parsed.success) return { ok: false, message: "Invalid choice." };
  let ids: string[];
  try {
    ids = addFoundCourses(db, student.id, parsed.data);
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Couldn't add those courses." };
  }
  if (ids.length > 0) await runSync(student);
  refreshEverywhere();
  return { ok: true, message: `Added ${ids.length} course${ids.length === 1 ? "" : "s"}.` };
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
