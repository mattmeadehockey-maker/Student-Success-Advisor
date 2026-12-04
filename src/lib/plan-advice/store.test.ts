import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/lib/db/connection";
import { courses, semesters, students, tasks } from "@/lib/db/schema";
import {
  clearFeedback,
  latestSnapshot,
  listFeedback,
  NOT_USEFUL_DAYS,
  recentNotUsefulKeys,
  saveSnapshot,
  setFeedback,
  SNAPSHOTS_KEPT,
  type SnapshotInput,
} from "./store";

let db: Db;
let a: { studentId: string; taskId: string };
let b: { studentId: string; taskId: string };

function student(name: string) {
  const studentId = db.insert(students).values({ name }).returning().get().id;
  const semesterId = db.insert(semesters).values({ studentId, name: "Fall" }).returning().get().id;
  const courseId = db
    .insert(courses)
    .values({ studentId, semesterId, code: "X 1", name: "X", term: "Fall", termStartDate: "2026-08-31" })
    .returning()
    .get().id;
  const taskId = db
    .insert(tasks)
    .values({ courseId, title: "Task", scheduledFor: "2026-09-01", estimatedMinutes: 30 })
    .returning()
    .get().id;
  return { studentId, taskId };
}

const snap = (extra: Partial<SnapshotInput> = {}): SnapshotInput => ({
  timeFrame: "week",
  periodKey: "2026-11-30",
  inputHash: "h1",
  signals: [{ id: "s1" }],
  candidates: [{ key: "k1" }],
  recommendations: { focus: "Start early", cards: [] },
  writer: "template",
  model: null,
  ...extra,
});

const day = (n: number) => new Date(Date.UTC(2026, 10, n, 12));

beforeEach(() => {
  db = openDb(":memory:");
  a = student("A");
  b = student("B");
});

describe("plan snapshots", () => {
  it("saves and reads back the newest snapshot for a time frame", () => {
    saveSnapshot(db, a.studentId, snap({ inputHash: "old" }), day(1));
    saveSnapshot(db, a.studentId, snap({ inputHash: "new" }), day(2));
    expect(latestSnapshot(db, a.studentId, "week")).toMatchObject({ inputHash: "new", writer: "template" });
    expect(latestSnapshot(db, a.studentId, "week")!.recommendations).toEqual({ focus: "Start early", cards: [] });
    expect(latestSnapshot(db, a.studentId, "month")).toBeNull();
    expect(latestSnapshot(db, a.studentId, "week", "2026-12-07")).toBeNull();
  });

  it("keeps only the newest few per time frame", () => {
    for (let i = 1; i <= SNAPSHOTS_KEPT + 3; i++) saveSnapshot(db, a.studentId, snap({ inputHash: `h${i}` }), day(i));
    saveSnapshot(db, a.studentId, snap({ timeFrame: "month", periodKey: "2026-11" }), day(1));
    const raw = (db as unknown as { $client: { prepare: (s: string) => { all: () => unknown[] } } }).$client;
    expect(raw.prepare("select * from plan_snapshots where time_frame = 'week'").all()).toHaveLength(SNAPSHOTS_KEPT);
    expect(raw.prepare("select * from plan_snapshots where time_frame = 'month'").all()).toHaveLength(1);
    expect(latestSnapshot(db, a.studentId, "week")!.inputHash).toBe(`h${SNAPSHOTS_KEPT + 3}`);
  });

  it("never shows one student's snapshot to another", () => {
    saveSnapshot(db, a.studentId, snap({ inputHash: "mine" }), day(1));
    expect(latestSnapshot(db, b.studentId, "week")).toBeNull();
  });
});

describe("plan feedback", () => {
  it("records, changes and clears a mark, one row per recommendation", () => {
    expect(setFeedback(db, a.studentId, "early:econ:2026-12-01", "done", null, day(1))).toEqual({ ok: true });
    expect(setFeedback(db, a.studentId, "early:econ:2026-12-01", "not-useful", null, day(2))).toEqual({ ok: true });
    const rows = listFeedback(db, a.studentId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: "not-useful", recommendationKey: "early:econ:2026-12-01" });
    expect(clearFeedback(db, a.studentId, "early:econ:2026-12-01")).toBe(true);
    expect(listFeedback(db, a.studentId)).toEqual([]);
    expect(clearFeedback(db, a.studentId, "early:econ:2026-12-01")).toBe(false);
  });

  it("remembers the task a recommendation became, and refuses another student's task", () => {
    expect(setFeedback(db, a.studentId, "k", "done", a.taskId, day(1))).toEqual({ ok: true });
    expect(listFeedback(db, a.studentId)[0].taskId).toBe(a.taskId);
    // Marking it again without a task keeps the link.
    setFeedback(db, a.studentId, "k", "done", null, day(2));
    expect(listFeedback(db, a.studentId)[0].taskId).toBe(a.taskId);
    expect(setFeedback(db, a.studentId, "k2", "done", b.taskId, day(3))).toMatchObject({ ok: false });
    expect(listFeedback(db, a.studentId)).toHaveLength(1);
  });

  it("rejects empty or huge keys and unknown statuses", () => {
    expect(setFeedback(db, a.studentId, "", "done")).toMatchObject({ ok: false });
    expect(setFeedback(db, a.studentId, "x".repeat(201), "done")).toMatchObject({ ok: false });
    expect(setFeedback(db, a.studentId, "k", "maybe" as never)).toMatchObject({ ok: false });
  });

  it("lists recent 'not useful' keys only, and only the student's own", () => {
    const now = day(30);
    setFeedback(db, a.studentId, "recent", "not-useful", null, new Date(now.getTime() - 2 * 86_400_000));
    setFeedback(
      db,
      a.studentId,
      "old",
      "not-useful",
      null,
      new Date(now.getTime() - (NOT_USEFUL_DAYS + 1) * 86_400_000),
    );
    setFeedback(db, a.studentId, "done-one", "done", null, now);
    setFeedback(db, b.studentId, "theirs", "not-useful", null, now);
    expect([...recentNotUsefulKeys(db, a.studentId, now)]).toEqual(["recent"]);
  });
});
