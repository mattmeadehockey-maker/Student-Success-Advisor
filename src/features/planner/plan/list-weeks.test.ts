import { describe, expect, it } from "vitest";
import { blockEnd, blockName, blockStart, firstBlockEnd } from "./list-weeks";

const label = (y: string) => y;

describe("List view blocks", () => {
  it("runs today to Sunday, then Monday to Sunday", () => {
    const today = "2026-12-10"; // Thursday
    expect(firstBlockEnd(today)).toBe("2026-12-13");
    expect(blockStart("2026-12-13", today)).toBe(today);
    expect(blockStart("2026-12-14", today)).toBe("2026-12-14");
    expect(blockStart("2026-12-20", today)).toBe("2026-12-14");
    expect(blockStart("2026-12-21", today)).toBe("2026-12-21");
    expect(blockEnd("2026-12-14", today)).toBe("2026-12-20");
    expect(blockName(today, today, label)).toBe("This week");
    expect(blockName("2026-12-14", today, label)).toBe("Next week");
    expect(blockName("2026-12-21", today, label)).toBe("Week of 2026-12-21");
  });
  it("on a Sunday runs Sunday to Saturday", () => {
    const today = "2026-12-13";
    expect(firstBlockEnd(today)).toBe("2026-12-19");
    expect(blockStart("2026-12-19", today)).toBe(today);
    expect(blockStart("2026-12-20", today)).toBe("2026-12-20");
  });
  it("on a Monday this week is the whole Monday-Sunday week", () => {
    expect(firstBlockEnd("2026-12-07")).toBe("2026-12-13");
  });
});
