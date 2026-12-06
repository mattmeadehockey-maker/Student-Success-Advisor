import { describe, expect, it } from "vitest";
import { allTimeZones, canonicalTimeZone } from "./timezone";

describe("canonicalTimeZone", () => {
  it("accepts real zones and returns the standard spelling", () => {
    expect(canonicalTimeZone("America/Chicago")).toBe("America/Chicago");
    expect(canonicalTimeZone(" america/new_york ")).toBe("America/New_York");
    expect(canonicalTimeZone("UTC")).toBe("UTC");
  });

  it("rejects anything else", () => {
    for (const bad of ["", "   ", "Mars/Olympus", "../etc/passwd", "x".repeat(100), null, undefined, 5, {}])
      expect(canonicalTimeZone(bad)).toBeNull();
  });
});

describe("allTimeZones", () => {
  it("lists the common zones and UTC, each one valid", () => {
    const zones = allTimeZones();
    expect(zones).toContain("America/New_York");
    expect(zones).toContain("Europe/London");
    expect(zones).toContain("UTC");
    expect(zones.every((z) => canonicalTimeZone(z) !== null)).toBe(true);
  });
});
