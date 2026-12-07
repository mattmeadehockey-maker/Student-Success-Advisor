import { describe, expect, it } from "vitest";
import { TOUR_STEPS } from "./steps";

describe("TOUR_STEPS", () => {
  it("opens with a welcome and sends people to Settings before the pages", () => {
    expect(TOUR_STEPS[0].title).toMatch(/welcome/i);
    expect(TOUR_STEPS[1].links?.map((l) => l.href)).toContain("/settings/connections#links");
  });

  it("has distinct titles and only site-internal links", () => {
    const titles = TOUR_STEPS.map((s) => s.title);
    expect(new Set(titles).size).toBe(titles.length);
    for (const l of TOUR_STEPS.flatMap((s) => s.links ?? [])) expect(l.href.startsWith("/")).toBe(true);
  });
});
