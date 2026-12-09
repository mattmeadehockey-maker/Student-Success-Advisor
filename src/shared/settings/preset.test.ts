import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { students } from "@/shared/db/schema";
import { applyBabson, autoApplyBabson, babsonPlan } from "./preset";

let db: Db;
let id: string;
const row = () => db.select().from(students).where(eq(students.id, id)).get()!;
beforeEach(() => {
  db = openDb(":memory:");
  id = db.insert(students).values({ name: "S" }).returning().get().id;
});

describe("Babson preset on a student", () => {
  it("applies to an untouched student: four lines and 128 credits", () => {
    expect(autoApplyBabson(db, id)).toBe(true);
    expect(row().creditsRequired).toBe(128);
    expect(row().honorsCutoffs?.map((l) => l.label)).toEqual([
      "Cum laude",
      "Dean's list",
      "Magna cum laude",
      "Summa cum laude",
    ]);
  });

  it("auto-apply leaves a student who already set something alone", () => {
    db.update(students).set({ creditsRequired: 120 }).where(eq(students.id, id)).run();
    expect(autoApplyBabson(db, id)).toBe(false);
    expect(row().creditsRequired).toBe(120);
    expect(row().honorsCutoffs).toBeNull();
  });

  it("the button path applies over filled settings, and a second apply changes nothing", () => {
    db.update(students).set({ creditsRequired: 120 }).where(eq(students.id, id)).run();
    expect(babsonPlan(db, id)?.changes.some((c) => c.overwrites)).toBe(true);
    applyBabson(db, id);
    expect(row().creditsRequired).toBe(128);
    expect(babsonPlan(db, id)?.upToDate).toBe(true);
  });

  it("a student of another school (no call) keeps defaults", () => {
    expect(row().honorsCutoffs).toBeNull();
    expect(row().creditsRequired).toBeNull();
  });
});
