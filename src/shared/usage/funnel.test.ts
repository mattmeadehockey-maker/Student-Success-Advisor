import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { accounts, students, studentIntegrations, syllabusDocs, usageEvents } from "@/shared/db/schema";
import { buildSeedData } from "@/shared/db/seed-data";
import { writeSeed } from "@/shared/db/seed-write";
import { activationFunnel, type FunnelRow } from "./funnel";

const DAY = 24 * 60 * 60_000;
const NOW = new Date("2026-12-09T12:00:00Z");

let db: Db;
let n = 0;
beforeEach(() => {
  db = openDb(":memory:");
  n = 0;
});

function student(opts: { daysAgo: number; confirmed?: boolean; admin?: boolean }): string {
  n += 1;
  const s = db
    .insert(students)
    .values({ name: `S${n}` })
    .returning()
    .get();
  db.insert(accounts)
    .values({
      studentId: s.id,
      username: `s${n}`,
      email: `s${n}@example.com`,
      passwordHash: "x",
      createdAt: new Date(NOW.getTime() - opts.daysAgo * DAY),
      emailVerifiedAt: opts.confirmed === false ? null : new Date(NOW.getTime() - opts.daysAgo * DAY),
      isAdmin: opts.admin ?? false,
    })
    .run();
  return s.id;
}

const use = (studentId: string, feature: string, daysAgo: number) =>
  db
    .insert(usageEvents)
    .values({ studentId, feature, day: new Date(NOW.getTime() - daysAgo * DAY).toISOString().slice(0, 10) })
    .run();

const get = (rows: FunnelRow[], key: string) => rows.find((r) => r.key === key)!;

describe("activationFunnel", () => {
  it("is all zeros with no students", () => {
    const f = activationFunnel(db, NOW);
    expect(f.allTime.rows.every((r) => r.count === 0)).toBe(true);
    expect(f.allTime.rows[0].percent).toBeNull();
  });

  it("counts each step and who has not done it yet", () => {
    const a = student({ daysAgo: 20 }); // does everything
    const b = student({ daysAgo: 20 }); // confirms, adds a key, never asks
    student({ daysAgo: 20, confirmed: false }); // never confirms
    const c = student({ daysAgo: 2 }); // new: confirmed and linked Canvas

    db.insert(syllabusDocs).values({ studentId: a, filePath: "x", status: "confirmed", confirmedAt: NOW }).run();
    db.insert(studentIntegrations).values({ studentId: a, canvasTokenEnc: "t", geminiKeyEnc: "g" }).run();
    db.insert(studentIntegrations).values({ studentId: b, geminiKeyEnc: "g" }).run();
    db.insert(studentIntegrations).values({ studentId: c, canvasIcsUrlEnc: "i" }).run();
    use(a, "chat", 1);
    use(a, "journal", 5); // 15 days after joining
    use(b, "journal", 19); // the day after joining: not a return

    const { rows } = activationFunnel(db, NOW).allTime;
    expect(rows.map((r) => r.count)).toEqual([4, 3, 1, 2, 2, 1, 1]);
    expect(get(rows, "confirmed").notYet).toBe(1); // signed up, never confirmed
    expect(get(rows, "syllabus").notYet).toBe(2); // b and c confirmed but applied no syllabus
    expect(get(rows, "canvas").notYet).toBe(1); // b has not linked Canvas
    expect(get(rows, "asked").notYet).toBe(2); // b and c never asked
    expect(rows[0].notYet).toBeNull();
    expect(rows[0].percent).toBe(100);
    expect(get(rows, "confirmed").percent).toBe(75);
  });

  it("a syllabus that was uploaded but not confirmed doesn't count", () => {
    const a = student({ daysAgo: 3 });
    db.insert(syllabusDocs).values({ studentId: a, filePath: "x", status: "ready" }).run();
    expect(get(activationFunnel(db, NOW).allTime.rows, "syllabus").count).toBe(0);
  });

  it("the last-30-days cohort leaves out older sign-ups, and reports who is old enough to come back", () => {
    student({ daysAgo: 60 });
    student({ daysAgo: 10 });
    student({ daysAgo: 3 });
    const f = activationFunnel(db, NOW);
    expect(f.allTime.rows[0].count).toBe(3);
    expect(f.last30.rows[0].count).toBe(2);
    expect(f.allTime.oldEnough).toBe(2);
    expect(f.last30.oldEnough).toBe(1);
  });

  it("leaves out admins and demo students", () => {
    student({ daysAgo: 5, admin: true });
    writeSeed(db, buildSeedData()); // a demo student has no account
    student({ daysAgo: 5 });
    expect(activationFunnel(db, NOW).allTime.rows[0].count).toBe(1);
  });
});
