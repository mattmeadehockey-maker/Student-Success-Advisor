/** Weekly recap: what's due, what posted and how courses moved, once a calendar week at the student's chosen time. */

import { eq } from "drizzle-orm";
import { buildDigest, snapshotOf } from "@/shared/digest/digest";
import type { Db } from "@/shared/db/connection";
import { digestSettings } from "@/shared/db/schema";
import { DEFAULTS } from "../kinds";
import { weekKey } from "../compose";
import { renderWeeklyRecap, recapTip } from "../emails";
import { localClock } from "../policy";
import { ensurePrefs } from "../store";
import type { Detector } from "../types";

/** The recap's "since" marker and course snapshot live in digest_settings (the old digest's table). */
function saveRecapState(db: Db, studentId: string, at: Date, snapshot: ReturnType<typeof snapshotOf>) {
  const prefs = ensurePrefs(db, studentId);
  const has = db.select().from(digestSettings).where(eq(digestSettings.studentId, studentId)).get();
  if (has) {
    db.update(digestSettings)
      .set({ lastSentAt: at, snapshot, updatedAt: at })
      .where(eq(digestSettings.studentId, studentId))
      .run();
  } else {
    db.insert(digestSettings)
      .values({
        studentId,
        enabled: !prefs.kindsOff.includes("weekly_recap"),
        token: prefs.token,
        lastSentAt: at,
        snapshot,
      })
      .run();
  }
}

export const recapDetector: Detector = (ctx) => {
  // Cheap pre-check: only look at the data on the student's recap day, from the chosen hour for two hours.
  const clock = localClock(ctx.now, ctx.timeZone);
  const day = ctx.prefs.recapDay ?? DEFAULTS.recapDay;
  const hour = ctx.prefs.recapHour ?? DEFAULTS.recapHour;
  if (clock.weekday !== day || clock.hour < hour || clock.hour >= hour + 2) return [];

  const state = ctx.db.select().from(digestSettings).where(eq(digestSettings.studentId, ctx.studentId)).get();
  const { digestCourses } = ctx.data();
  const digest = buildDigest({
    now: ctx.now,
    timeZone: ctx.timeZone,
    courses: digestCourses,
    since: state?.lastSentAt ?? null,
    before: state?.snapshot ?? null,
  });
  if (digest.empty) return [];
  const belowTarget = ctx
    .data()
    .courses.filter((c) => c.goalChosen && c.percent !== null && c.percent < c.targetPercent);
  const tip = recapTip({
    due: digest.due,
    belowTarget: belowTarget.map((c) => ({ code: c.code, goal: c.targetGrade ?? "" })),
  });
  const facts = [
    digest.due.length ? `${digest.due.length} due this week` : null,
    digest.posted.length ? `${digest.posted.length} new scores` : null,
    ...digest.moves.map((m) => `${m.course} ${m.letter ?? ""}`.trim()),
  ].filter((f): f is string => !!f);
  return [
    {
      kind: "weekly_recap",
      dedupeKey: `weekly_recap:${ctx.studentId}:${weekKey(ctx.now, ctx.timeZone)}`,
      facts,
      build: (b) => renderWeeklyRecap(b, digest, tip),
      afterSend: (db, at) => saveRecapState(db, ctx.studentId, at, snapshotOf(digestCourses)),
    },
  ];
};
