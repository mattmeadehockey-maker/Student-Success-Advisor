import { readFileSync } from "node:fs";
import Database from "better-sqlite3";
import { describe, expect, it } from "vitest";
import { clampStep, SETUP_DONE, SETUP_STEPS, setupProgress } from "./setup-steps";

const NOW = new Date("2026-12-12T12:00:00Z");

describe("setup steps", () => {
  it("has five screens, with the current grades before the files, and done after the last", () => {
    expect(SETUP_STEPS).toEqual(["About you", "School site", "Courses", "Your grades", "Your files"]);
    expect(SETUP_DONE).toBe(6);
    expect(clampStep(99)).toBe(6);
    expect(clampStep(0)).toBe(1);
  });

  it("offers the grades step to a student who skipped there, and nothing to one who finished", () => {
    expect(setupProgress({ onboardingDoneAt: NOW, onboardingStep: 4, setupHidden: false })).toEqual({
      done: 3,
      next: "Your grades",
      total: 5,
    });
    expect(setupProgress({ onboardingDoneAt: NOW, onboardingStep: SETUP_DONE, setupHidden: false })).toBeNull();
  });
});

describe("migration 0064", () => {
  it("moves accounts that finished the four-step setup to the new 'done', and leaves the rest", () => {
    const sql = readFileSync("drizzle/0064_setup_steps.sql", "utf8");
    const db = new Database(":memory:");
    db.exec("create table students (id text primary key, onboarding_step integer not null default 0)");
    const add = db.prepare("insert into students (id, onboarding_step) values (?, ?)");
    for (const [id, step] of [
      ["never", 0],
      ["middle", 3],
      ["files", 4],
      ["finished", 5],
      ["finished-new", 6],
    ] as const)
      add.run(id, step);
    db.exec(sql);
    const steps = Object.fromEntries(
      (db.prepare("select id, onboarding_step s from students").all() as { id: string; s: number }[]).map((r) => [
        r.id,
        r.s,
      ]),
    );
    expect(steps).toEqual({ never: 0, middle: 3, files: 4, finished: 6, "finished-new": 6 });
  });
});
