import { describe, expect, it, vi } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { accounts, assignments, courses, gradingCategories, students } from "@/shared/db/schema";
import { latestCanvasCompare, listDaily, rollUp } from "./daily";
import { compareWithCanvas } from "./canvas-compare";
import { healthTiles } from "./status";
import { HEALTH_KINDS } from "@/shared/db/schema";
import { createAccount } from "@/shared/auth/accounts";

vi.mock("server-only", () => ({}));

const NOW = new Date("2026-12-20T12:00:00Z");
const HOUR = 3_600_000;

/** A course where we score 90% (9/10 graded), with the Canvas score and sync time given. */
function seed(db: Db, label: string, canvas: number | null, syncedHoursAgo: number | null) {
  const s = db.insert(students).values({ name: label, firstName: label }).returning().get();
  const course = db
    .insert(courses)
    .values({
      studentId: s.id,
      name: label,
      code: `C ${label}`,
      term: "Fall",
      termStartDate: "2026-09-01",
      gradingMode: "weighted",
      canvasCurrentScore: canvas,
      canvasScoreSyncedAt: syncedHoursAgo === null ? null : new Date(NOW.getTime() - syncedHoursAgo * HOUR),
    })
    .returning()
    .get();
  const cat = db
    .insert(gradingCategories)
    .values({ courseId: course.id, name: "All", weight: 100, position: 0 })
    .returning()
    .get();
  db.insert(assignments)
    .values({ courseId: course.id, categoryId: cat.id, title: "Test", pointsPossible: 10, score: 9, status: "graded" })
    .run();
}

describe("the nightly comparison with Canvas", () => {
  it("counts fresh scores, and how many of them differ by more than the gap", () => {
    const db = openDb(":memory:");
    seed(db, "match", 90, 1); // ours 90, Canvas 90: fine
    seed(db, "close", 90.8, 2); // within 1 point: fine
    seed(db, "off", 84, 3); // 6 points apart and fresh: differs
    seed(db, "old", 70, 20); // far apart but an old snapshot: not counted
    seed(db, "none", null, null); // no Canvas score: not counted
    expect(compareWithCanvas(db, NOW)).toEqual({ compared: 3, differs: 1 });
  });

  it("is zero on an empty site", () => {
    expect(compareWithCanvas(openDb(":memory:"), NOW)).toEqual({ compared: 0, differs: 0 });
  });

  it("is stored in the daily roll-up and read back as the latest comparison", () => {
    const db = openDb(":memory:");
    createAccount(db, { username: "a", email: "a@example.com", passwordHash: "x" });
    // Signed up before the fixed night, whatever today is (the roll-up starts at the first sign-up day).
    db.update(accounts)
      .set({ createdAt: new Date(NOW.getTime() - 30 * 24 * HOUR) })
      .run();
    seed(db, "match", 90, 1);
    seed(db, "off", 80, 1);
    rollUp(db, NOW);
    expect(listDaily(db, 5).at(-1)).toMatchObject({ canvasCompared: 2, canvasDiffers: 1 });
    expect(latestCanvasCompare(db)).toEqual({ day: "2026-12-20", compared: 2, differs: 1 });
    // A later night with nothing fresh keeps yesterday's figure for yesterday.
    rollUp(db, new Date(NOW.getTime() + 24 * HOUR));
    const rows = listDaily(db, 5);
    expect(rows.at(-1)).toMatchObject({ canvasCompared: 0, canvasDiffers: 0 });
    expect(rows.at(-2)).toMatchObject({ day: "2026-12-20", canvasCompared: 2, canvasDiffers: 1 });
    expect(latestCanvasCompare(db)).toMatchObject({ day: "2026-12-20" });
  });
});

describe("the Grades vs Canvas tile", () => {
  const quiet = HEALTH_KINDS.map((kind) => ({ kind, ok24: 0, failed24: 0, ok7: 0, failed7: 0, lastFailure: null }));
  const base = { newestBackup: "2026-12-20", diskFree: 0.6, emailConfigured: true, production: true };
  const tile = (canvasCompare: { compared: number; differs: number } | null) =>
    healthTiles(quiet, { ...base, canvasCompare }, NOW).find((t) => t.key === "canvas");

  it("is absent before any comparison, green when all match, amber for a few, red for many", () => {
    expect(tile(null)).toBeUndefined();
    expect(tile({ compared: 8, differs: 0 })).toMatchObject({ level: "good", headline: "All 8 courses match Canvas" });
    expect(tile({ compared: 20, differs: 1 })).toMatchObject({
      level: "warn",
      headline: "1 of 20 courses differ from Canvas",
    });
    expect(tile({ compared: 8, differs: 3 })?.level).toBe("bad");
  });
});
