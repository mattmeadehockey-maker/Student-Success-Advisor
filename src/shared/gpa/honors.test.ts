import { describe, expect, it } from "vitest";
import { DEFAULT_HONORS, honorLevels, honorsStatus, parseHonors } from "./honors";

describe("honorsStatus", () => {
  it("finds the level reached and the next one", () => {
    const s = honorsStatus(3.55, DEFAULT_HONORS);
    expect(s.earned?.label).toBe("Magna cum laude");
    expect(s.next?.label).toBe("Summa cum laude");
  });
  it("has no level below the lowest, and no next at the top", () => {
    expect(honorsStatus(3.0, DEFAULT_HONORS)).toMatchObject({ earned: null, next: { label: "Cum laude" } });
    expect(honorsStatus(3.9, DEFAULT_HONORS).next).toBeNull();
  });
  it("counts a GPA exactly on the line", () => {
    expect(honorsStatus(3.5, DEFAULT_HONORS).earned?.label).toBe("Magna cum laude");
  });
  it("handles no GPA yet", () => {
    expect(honorsStatus(null, DEFAULT_HONORS)).toEqual({ earned: null, next: DEFAULT_HONORS[0] });
  });
});

describe("parseHonors", () => {
  it("accepts rising cutoffs and keeps the labels", () => {
    const r = parseHonors(["3.2", "3.4", "3.7"]);
    expect(r).toEqual({
      ok: true,
      levels: [
        { label: "Cum laude", minGpa: 3.2 },
        { label: "Magna cum laude", minGpa: 3.4 },
        { label: "Summa cum laude", minGpa: 3.7 },
      ],
    });
  });
  it("treats all-empty as the defaults", () => {
    expect(parseHonors(["", " ", null])).toEqual({ ok: true, levels: null });
  });
  it("rejects partial, out-of-range and non-rising input", () => {
    expect(parseHonors(["3.2", "", "3.7"]).ok).toBe(false);
    expect(parseHonors(["3.2", "5", "3.7"]).ok).toBe(false);
    expect(parseHonors(["3.5", "3.4", "3.7"]).ok).toBe(false);
  });
  it("uses saved levels or the defaults", () => {
    expect(honorLevels(null)).toBe(DEFAULT_HONORS);
    expect(honorLevels([{ label: "X", minGpa: 3 }])).toHaveLength(1);
  });
});
