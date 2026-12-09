import { describe, expect, it } from "vitest";
import { DEFAULT_HONORS } from "./honors";
import { BABSON_PRESET, isBabsonSchool, planPreset } from "./presets";

describe("Babson preset", () => {
  it("has the confirmed numbers", () => {
    expect(BABSON_PRESET.creditsRequired).toBe(128);
    expect(BABSON_PRESET.lines.map((l) => [l.label, l.minGpa, l.scope ?? "cumulative"])).toEqual([
      ["Cum laude", 3.3, "cumulative"],
      ["Magna cum laude", 3.5, "cumulative"],
      ["Summa cum laude", 3.75, "cumulative"],
      ["Dean's list", 3.3, "semester"],
    ]);
  });

  it("recognizes Babson in a free-text school", () => {
    expect(isBabsonSchool("Babson College")).toBe(true);
    expect(isBabsonSchool(" babson ")).toBe(true);
    expect(isBabsonSchool("Boston College")).toBe(false);
    expect(isBabsonSchool(null)).toBe(false);
  });

  it("over untouched settings adds the Dean's list and the credits and replaces nothing", () => {
    const plan = planPreset({ honors: null, creditsRequired: null }, BABSON_PRESET);
    expect(plan.changes.map((c) => c.what)).toEqual(["GPA line: Dean's list", "Credits to graduate"]);
    expect(plan.changes.every((c) => !c.overwrites)).toBe(true);
    expect(plan.honors).toHaveLength(4);
    expect(plan.creditsRequired).toBe(128);
  });

  it("over filled settings marks what it replaces and keeps the student's own lines", () => {
    const plan = planPreset(
      {
        honors: [
          { label: "Cum laude", minGpa: 3.2 },
          { label: "Scholarship", minGpa: 3.0 },
        ],
        creditsRequired: 120,
      },
      BABSON_PRESET,
    );
    expect(plan.changes.find((c) => c.what === "Cum laude")).toMatchObject({
      from: "Cum laude 3.20",
      overwrites: true,
    });
    expect(plan.changes.find((c) => c.what === "Credits to graduate")).toMatchObject({ from: "120", overwrites: true });
    expect(plan.honors.map((l) => l.label)).toContain("Scholarship");
    expect(plan.honors).toHaveLength(5);
  });

  it("is up to date once applied", () => {
    const first = planPreset({ honors: DEFAULT_HONORS, creditsRequired: null }, BABSON_PRESET);
    const again = planPreset({ honors: first.honors, creditsRequired: 128 }, BABSON_PRESET);
    expect(again.upToDate).toBe(true);
    expect(again.changes).toEqual([]);
  });
});
