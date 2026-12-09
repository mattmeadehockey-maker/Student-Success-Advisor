import { describe, expect, it } from "vitest";
import { openDb } from "@/shared/db/connection";
import { addCost, dollars, monthlyCosts, parseDollars, removeCost } from "./costs";

describe("costs", () => {
  it("reads dollar amounts", () => {
    expect(parseDollars("12.50")).toBe(1250);
    expect(parseDollars("$7")).toBe(700);
    expect(parseDollars("0.5")).toBe(50);
    expect(parseDollars("abc")).toBeNull();
    expect(parseDollars("-3")).toBeNull();
    expect(parseDollars("1.234")).toBeNull();
  });

  it("sums bills by month, newest first, and removes one", () => {
    const db = openDb(":memory:");
    expect(addCost(db, { month: "2026-11", label: "Fly (server)", amount: "5" }).ok).toBe(true);
    expect(addCost(db, { month: "2026-12", label: "Fly (server)", amount: "6.40" }).ok).toBe(true);
    expect(addCost(db, { month: "2026-12", label: "Domain name", amount: "1.25" }).ok).toBe(true);
    expect(addCost(db, { month: "2026-13", label: "x", amount: "1" }).ok).toBe(false);
    expect(addCost(db, { month: "2026-12", label: " ", amount: "1" }).ok).toBe(false);
    const months = monthlyCosts(db);
    expect(months.map((m) => [m.month, m.totalCents])).toEqual([
      ["2026-12", 765],
      ["2026-11", 500],
    ]);
    removeCost(db, months[0].entries[0].id);
    expect(monthlyCosts(db)[0].entries).toHaveLength(1);
    expect(dollars(765)).toBe("$7.65");
  });
});
