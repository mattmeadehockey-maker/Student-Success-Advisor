import { describe, expect, it } from "vitest";
import { openDb } from "@/shared/db/connection";
import { students } from "@/shared/db/schema";
import {
  addJournalEntry,
  listJournal,
  listSavedHabits,
  removeSavedHabit,
  saveHabitEntry,
} from "@/features/journal/lib/journal";
import { HABIT_BANK, bankHabit, type Habit } from "./lib/habit-bank";
import { personalHabits, type PatternInput } from "./lib/personal-habits";
import { habitRotation, pickHabit } from "./lib/pick-habit";

const P = (id: string): Habit => ({ id, title: id, why: "", source: "Your scores" });
const G = (id: string): Habit => ({ id, title: id, why: "", source: "Study" });

describe("habit bank", () => {
  it("has about 60 habits with unique ids, a title, a reason and a source each", () => {
    expect(HABIT_BANK.length).toBeGreaterThanOrEqual(55);
    expect(new Set(HABIT_BANK.map((h) => h.id)).size).toBe(HABIT_BANK.length);
    for (const h of HABIT_BANK) {
      expect(h.title.length, h.id).toBeGreaterThan(5);
      expect(h.title.length, h.id).toBeLessThanOrEqual(60);
      expect(h.why.length, h.id).toBeGreaterThan(20);
      expect(h.source, h.id).toMatch(/\d{4}/);
      expect(h.id.startsWith("personal-")).toBe(false);
    }
    expect(bankHabit("test-yourself")?.title).toBe("Close the book and recall what you just read");
  });
});

describe("pickHabit", () => {
  const general = [G("g1"), G("g2"), G("g3")];

  it("alternates personal and general habits while personal ones last", () => {
    expect(habitRotation({ personal: [P("p1"), P("p2")], general, saved: [] }).map((h) => h.id)).toEqual([
      "p1",
      "g1",
      "p2",
      "g2",
      "g3",
    ]);
  });

  it("doesn't repeat a habit until every one has shown", () => {
    const choice = { personal: [P("p1")], general, saved: [] };
    const round = [0, 1, 2, 3].map((v) => pickHabit(choice, v)!.id);
    expect(new Set(round).size).toBe(4);
    expect(pickHabit(choice, 4)!.id).toBe(round[0]);
  });

  it("skips habits already saved, and returns nothing once all are saved", () => {
    const choice = { personal: [P("p1")], general, saved: ["p1", "g2"] };
    expect([0, 1, 2].map((v) => pickHabit(choice, v)!.id)).toEqual(["g1", "g3", "g1"]);
    expect(pickHabit({ personal: [], general, saved: ["g1", "g2", "g3"] }, 0)).toBeNull();
  });

  it("uses the built-in bank by default", () => {
    expect(pickHabit({ personal: [], saved: [] }, 0)).toEqual(HABIT_BANK[0]);
  });
});

describe("personalHabits", () => {
  const empty: PatternInput = {
    timing: { buckets: [], sample: 0, takeaway: null, coverage: { graded: 0, timed: 0, late: 0 }, fallback: null },
    crunch: { groups: [], graded: 0, takeaway: null },
    kinds: { rows: [], takeaway: null, sample: 0 },
    months: [],
  };

  it("gives nothing without enough graded work", () => {
    expect(personalHabits(empty)).toEqual([]);
  });

  it("words each pattern with the student's own numbers", () => {
    const habits = personalHabits({
      timing: {
        ...empty.timing,
        buckets: [
          { id: "late", label: "Late", count: 0, avg: null },
          { id: "last-minute", label: "Under 2 hours early", count: 5, avg: 82 },
          { id: "same-day", label: "2–24 hours early", count: 1, avg: 95 },
          { id: "few-days", label: "1–3 days early", count: 4, avg: 88 },
          { id: "early", label: "3+ days early", count: 0, avg: null },
        ],
      },
      crunch: {
        graded: 12,
        takeaway: null,
        groups: [
          { id: "light", label: "Light weeks (1–2 due)", weeks: 3, count: 6, avg: 91 },
          { id: "busy", label: "Busy weeks (3–4 due)", weeks: 2, count: 4, avg: 90 },
          { id: "crunch", label: "Crunch weeks (5+ due)", weeks: 1, count: 5, avg: 80 },
        ],
      },
      kinds: {
        sample: 10,
        takeaway: null,
        rows: [
          { type: "exam", label: "Exams", avg: 78, count: 3, lost: 10, lostShare: 60 },
          { type: "homework", label: "Homework", avg: 95, count: 7, lost: 3, lostShare: 40 },
        ],
      },
      months: [
        { month: "2026-09", label: "Sep 2026", count: 5, avg: 92 },
        { month: "2026-10", label: "Oct 2026", count: 2, avg: 70 },
        { month: "2026-11", label: "Nov 2026", count: 4, avg: 85 },
      ],
    });
    expect(habits.map((h) => h.id)).toEqual([
      "personal-timing",
      "personal-crunch",
      "personal-kind-exam",
      "personal-months",
    ]);
    expect(habits[0].why).toContain("You score 6 points higher on work turned in 1–3 days early");
    expect(habits[1].title).toBe("Get ahead the week before crunch weeks");
    expect(habits[1].why).toContain("91%");
    expect(habits[2].title).toBe("Take a practice test before exams");
    expect(habits[3].why).toBe("Your average has gone from 92% in Sep 2026 to 85% in Nov 2026.");
    for (const h of habits) expect(h.source).toBe("Your scores");
  });

  it("leaves out a pattern where later hand-ins score better (not a habit to copy)", () => {
    const habits = personalHabits({
      ...empty,
      timing: {
        ...empty.timing,
        buckets: [
          { id: "last-minute", label: "Under 2 hours early", count: 5, avg: 95 },
          { id: "few-days", label: "1–3 days early", count: 4, avg: 80 },
        ],
      },
    });
    expect(habits).toEqual([]);
  });
});

describe("saved habits in the journal", () => {
  it("are kept apart from entries, saved once, and removed only as habits", () => {
    const db = openDb(":memory:");
    const a = db.insert(students).values({ name: "A" }).returning().get().id;
    const b = db.insert(students).values({ name: "B" }).returning().get().id;
    const habit = HABIT_BANK[0];
    const first = saveHabitEntry(db, a, habit);
    expect(first.ok).toBe(true);
    expect(saveHabitEntry(db, a, habit)).toEqual(first);
    const note = addJournalEntry(db, a, {
      note: "Busy",
      tag: "Busy week",
      impact: null,
      courseIds: [],
      eventStart: null,
      eventEnd: null,
    });
    expect(listJournal(db, a).map((e) => e.note)).toEqual(["Busy"]);
    const saved = listSavedHabits(db, a);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ habitId: habit.id, title: habit.title, why: habit.why });
    expect(listSavedHabits(db, b)).toEqual([]);
    expect(pickHabit({ personal: [], saved: saved.map((h) => h.habitId) }, 0)?.id).not.toBe(habit.id);
    // A note can't be removed as a habit, nor B's habit by A.
    if (!note.ok) throw new Error("fixture");
    expect(removeSavedHabit(db, a, note.id)).toBe(false);
    expect(removeSavedHabit(db, b, saved[0].id)).toBe(false);
    expect(removeSavedHabit(db, a, saved[0].id)).toBe(true);
    expect(listSavedHabits(db, a)).toEqual([]);
    expect(listJournal(db, a)).toHaveLength(1);
  });
});
