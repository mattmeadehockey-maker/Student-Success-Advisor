import { describe, expect, it } from "vitest";
import { pastDisplayOrder } from "./past-order";

const t = (id: string, position: number | null = null) => ({ id, position });

describe("pastDisplayOrder", () => {
  it("lists newest first until the student reorders", () => {
    expect(pastDisplayOrder([t("a"), t("b"), t("c")]).map((x) => x.id)).toEqual(["c", "b", "a"]);
  });
  it("follows the saved order", () => {
    expect(pastDisplayOrder([t("a", 1), t("b", 0), t("c", 2)]).map((x) => x.id)).toEqual(["b", "a", "c"]);
  });
  it("puts a semester with no saved place at the top", () => {
    expect(pastDisplayOrder([t("a", 1), t("b", 0), t("new")]).map((x) => x.id)).toEqual(["new", "b", "a"]);
  });
});
