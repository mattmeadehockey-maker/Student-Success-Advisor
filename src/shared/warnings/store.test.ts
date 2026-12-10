import { describe, expect, it } from "vitest";
import { openDb } from "@/shared/db/connection";
import { students } from "@/shared/db/schema";
import { clearAll, clearOne, dismiss, hiddenKeys, importKeys, listDismissed, restore, restoreAll } from "./store";

function setup() {
  const db = openDb(":memory:");
  const a = db.insert(students).values({ name: "A" }).returning().get().id;
  const b = db.insert(students).values({ name: "B" }).returning().get().id;
  return { db, a, b };
}

describe("dismissed warnings", () => {
  it("dismisses once per key and lists newest first", () => {
    const { db, a } = setup();
    dismiss(db, a, { key: "k1", title: "First" }, new Date(1000));
    dismiss(db, a, { key: "k2", title: "Second", detail: "d", href: "/x" }, new Date(2000));
    dismiss(db, a, { key: "k1", title: "First again" }, new Date(3000));
    const list = listDismissed(db, a);
    expect(list.map((w) => w.key)).toEqual(["k2", "k1"]);
    expect(list[1].title).toBe("First again");
    expect(list[0]).toMatchObject({ detail: "d", href: "/x" });
  });

  it("restores one or all, per student", () => {
    const { db, a, b } = setup();
    dismiss(db, a, { key: "k1", title: "t" });
    dismiss(db, a, { key: "k2", title: "t" });
    dismiss(db, b, { key: "k1", title: "t" });
    restore(db, a, "k1");
    expect(listDismissed(db, a).map((w) => w.key)).toEqual(["k2"]);
    expect(listDismissed(db, b)).toHaveLength(1);
    restoreAll(db, a);
    expect(listDismissed(db, a)).toEqual([]);
    expect(listDismissed(db, b)).toHaveLength(1);
  });

  it("imports old local keys without overwriting saved text", () => {
    const { db, a } = setup();
    dismiss(db, a, { key: "k1", title: "Kept" });
    importKeys(db, a, ["k1", "old"]);
    const list = listDismissed(db, a);
    expect(list.find((w) => w.key === "k1")?.title).toBe("Kept");
    expect(list.find((w) => w.key === "old")?.title).toBe("A warning you hid earlier");
  });

  it("clearing for good takes warnings off the list but keeps them hidden, per student", () => {
    const { db, a, b } = setup();
    dismiss(db, a, { key: "k1", title: "One" });
    dismiss(db, a, { key: "k2", title: "Two" });
    dismiss(db, b, { key: "k1", title: "B one" });
    clearOne(db, a, "k1");
    expect(listDismissed(db, a).map((w) => w.key)).toEqual(["k2"]);
    expect(hiddenKeys(db, a).sort()).toEqual(["k1", "k2"]);
    restoreAll(db, a);
    expect(hiddenKeys(db, a)).toEqual(["k1"]);
    dismiss(db, a, { key: "k3", title: "Three" });
    clearAll(db, a);
    expect(listDismissed(db, a)).toEqual([]);
    expect(hiddenKeys(db, a).sort()).toEqual(["k1", "k3"]);
    expect(listDismissed(db, b)).toHaveLength(1);
  });
});
