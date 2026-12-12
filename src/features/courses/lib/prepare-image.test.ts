import { describe, expect, it } from "vitest";
import { scaleFor } from "./prepare-image";

describe("scaleFor", () => {
  it("leaves a normal screenshot alone and shrinks wide or very tall ones", () => {
    expect(scaleFor(1400, 900)).toBe(1);
    expect(scaleFor(3600, 2000)).toBeCloseTo(0.5);
    expect(scaleFor(1500, 12000)).toBeCloseTo(0.5);
    expect(scaleFor(0, 0)).toBe(1);
  });
});
