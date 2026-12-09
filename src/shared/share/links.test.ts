import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { shareLinks, students } from "@/shared/db/schema";
import {
  MAX_LIVE_LINKS,
  SHARE_DAYS,
  createShareLink,
  listLiveShareLinks,
  openShareLink,
  revokeAllShareLinks,
  revokeShareLink,
} from "./links";

const NOW = new Date("2026-12-10T12:00:00Z");
const DAY = 86_400_000;
let db: Db;
let a: string;
let b: string;

beforeEach(() => {
  db = openDb(":memory:");
  a = db.insert(students).values({ name: "A" }).returning({ id: students.id }).get().id;
  b = db.insert(students).values({ name: "B" }).returning({ id: students.id }).get().id;
});

describe("share links", () => {
  it("works for seven days, then stops, and shows whose grades it is", () => {
    const made = createShareLink(db, a, NOW)!;
    expect(made.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(made.expiresAt.getTime()).toBe(NOW.getTime() + SHARE_DAYS * DAY);
    expect(openShareLink(db, made.token, new Date(NOW.getTime() + 6 * DAY))?.studentId).toBe(a);
    expect(openShareLink(db, made.token, new Date(NOW.getTime() + 7 * DAY + 1))).toBeNull();
  });

  it("keeps only a hash of the token", () => {
    const made = createShareLink(db, a, NOW)!;
    const row = db.select().from(shareLinks).get()!;
    expect(row.tokenHash).not.toContain(made.token);
    expect(JSON.stringify(row)).not.toContain(made.token);
  });

  it("stops at once when ended, and only the owner can end it", () => {
    const made = createShareLink(db, a, NOW)!;
    const id = listLiveShareLinks(db, a, NOW)[0].id;
    revokeShareLink(db, b, id, NOW); // not B's
    expect(openShareLink(db, made.token, NOW)?.studentId).toBe(a);
    revokeShareLink(db, a, id, NOW);
    expect(openShareLink(db, made.token, NOW)).toBeNull();
    expect(listLiveShareLinks(db, a, NOW)).toEqual([]);
  });

  it("refuses a token of the wrong shape or one that was never made", () => {
    createShareLink(db, a, NOW);
    for (const t of ["", "abc", "x".repeat(43), "x".repeat(44), "../".repeat(15), "%".repeat(43)])
      expect(openShareLink(db, t, NOW), t).toBeNull();
  });

  it("records when it was last opened, and lists only this student's live links", () => {
    const made = createShareLink(db, a, NOW)!;
    createShareLink(db, b, NOW);
    expect(listLiveShareLinks(db, a, NOW)[0].lastViewedAt).toBeNull();
    openShareLink(db, made.token, new Date(NOW.getTime() + 1000));
    const mine = listLiveShareLinks(db, a, NOW);
    expect(mine).toHaveLength(1);
    expect(mine[0].lastViewedAt?.getTime()).toBe(NOW.getTime() + 1000);
  });

  it("limits how many are live at once, counting only live ones", () => {
    for (let i = 0; i < MAX_LIVE_LINKS; i++) expect(createShareLink(db, a, NOW)).not.toBeNull();
    expect(createShareLink(db, a, NOW)).toBeNull();
    revokeAllShareLinks(db, a, NOW);
    expect(createShareLink(db, a, NOW)).not.toBeNull();
  });

  it("goes with the student", () => {
    createShareLink(db, a, NOW);
    db.delete(students).where(eq(students.id, a)).run();
    expect(db.select().from(shareLinks).all()).toEqual([]);
  });
});
