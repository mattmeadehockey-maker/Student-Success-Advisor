import { describe, expect, it } from "vitest";
import { hiddenCss, restoreHiddenScript, safeId } from "./hideable-state";

describe("hideable-state", () => {
  it("keeps only characters that are safe inside a CSS selector", () => {
    expect(safeId('rules-abc"]{x}-2')).toBe("rules-abc---x--2");
  });

  it("writes one hiding rule per id", () => {
    expect(hiddenCss(["a", "b:1"])).toBe(
      '[data-hideable="a"]{display:none!important}[data-hideable="b:1"]{display:none!important}',
    );
    expect(hiddenCss([])).toBe("");
  });

  it("restores the same rules before first paint", () => {
    expect(restoreHiddenScript).toContain("hidden-warnings");
    expect(restoreHiddenScript).toContain("display:none!important");
  });
});
