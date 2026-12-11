/** Things that are broken and worth telling a student about: a stale Canvas connection, a syllabus waiting for them. */

import { weekKey } from "../compose";
import { renderCanvasBroken, renderSyllabusReview } from "../emails";
import type { Detector } from "../types";

const DAY = 24 * 60 * 60_000;
const HOUR = 60 * 60_000;

/** The Canvas sync has been failing for over a day after having worked before. */
export const canvasBrokenDetector: Detector = (ctx) => {
  const { canvas } = ctx.data();
  if (!canvas?.lastError || !canvas.lastSyncedAt) return [];
  if (ctx.now.getTime() - canvas.lastSyncedAt.getTime() < DAY) return [];
  return [
    {
      kind: "canvas_broken",
      dedupeKey: `canvas_broken:${ctx.studentId}:${weekKey(ctx.now, ctx.timeZone)}`,
      facts: ["Canvas sync failing"],
      build: (b) => renderCanvasBroken(b, { since: canvas.lastSyncedAt, timeZone: ctx.timeZone }),
    },
  ];
};

/** A syllabus has been "ready" for a day (first reminder) and again after four days (second and last). */
export const syllabusReviewDetector: Detector = (ctx) => {
  for (const doc of ctx.data().syllabiToReview) {
    const age = ctx.now.getTime() - doc.readyAt.getTime();
    if (age < 24 * HOUR || age > 14 * DAY) continue;
    const tier = age >= 4 * DAY ? 2 : 1;
    return [
      {
        kind: "syllabus_review",
        dedupeKey: `syllabus_review:${doc.id}:${tier}`,
        facts: [`${doc.name} is waiting for review`],
        build: (b) => renderSyllabusReview(b, { docId: doc.id, name: doc.name }),
      },
    ];
  }
  return [];
};
