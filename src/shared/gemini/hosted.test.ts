import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { students } from "@/shared/db/schema";
import { HOSTED_CHAT_PER_DAY, HOSTED_DOCS_PER_WEEK, claimHosted } from "./hosted";

let db: Db;
let a: string;
let b: string;
beforeEach(() => {
  db = openDb(":memory:");
  a = db.insert(students).values({ name: "A" }).returning().get().id;
  b = db.insert(students).values({ name: "B" }).returning().get().id;
});
const now = new Date("2026-12-10T15:00:00Z");

describe("hosted AI allowance", () => {
  it("allows a day's messages, then asks for an own key; another account is unaffected; tomorrow resets", () => {
    for (let i = 0; i < HOSTED_CHAT_PER_DAY; i++) expect(claimHosted(db, a, "chat", now).ok).toBe(true);
    const over = claimHosted(db, a, "chat", now);
    expect(over.ok).toBe(false);
    expect(!over.ok && over.message).toContain("own free Google key");
    expect(claimHosted(db, b, "chat", now).ok).toBe(true);
    expect(claimHosted(db, a, "chat", new Date("2026-12-11T15:00:00Z")).ok).toBe(true);
  });

  it("limits readings per week, separately from chat", () => {
    for (let i = 0; i < HOSTED_DOCS_PER_WEEK; i++) expect(claimHosted(db, a, "doc", now).ok).toBe(true);
    expect(claimHosted(db, a, "doc", now).ok).toBe(false);
    expect(claimHosted(db, a, "chat", now).ok).toBe(true);
    expect(claimHosted(db, a, "doc", new Date("2026-12-17T15:00:00Z")).ok).toBe(true);
  });

  it("stops everyone at the monthly cap", () => {
    expect(claimHosted(db, a, "chat", now, 2).ok).toBe(true);
    expect(claimHosted(db, b, "chat", now, 2).ok).toBe(true);
    expect(claimHosted(db, a, "chat", now, 2).ok).toBe(false);
    expect(claimHosted(db, b, "doc", now, 2).ok).toBe(false);
  });
});
