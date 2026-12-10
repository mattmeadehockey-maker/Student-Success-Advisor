import { describe, expect, it } from "vitest";
import { openDb } from "@/shared/db/connection";
import { students } from "@/shared/db/schema";
import type { DueNotification } from "./due";
import {
  deleteAllRead,
  deleteNotification,
  listNotifications,
  markAllRead,
  markRead,
  syncNotifications,
} from "./store";

const n = (key: string, title = key): DueNotification => ({ key, kind: "canvas", title, body: null, href: "/x" });

function setup() {
  const db = openDb(":memory:");
  const a = db.insert(students).values({ name: "A" }).returning().get().id;
  const b = db.insert(students).values({ name: "B" }).returning().get().id;
  return { db, a, b };
}

describe("notifications store", () => {
  it("adds each key once and lists newest first", () => {
    const { db, a } = setup();
    syncNotifications(db, a, [n("one")], new Date(1000));
    syncNotifications(db, a, [n("one"), n("two")], new Date(2000));
    const list = listNotifications(db, a);
    expect(list.map((x) => x.title)).toEqual(["two", "one"]);
    expect(list.every((x) => !x.read)).toBe(true);
  });

  it("resolves what is no longer true and brings it back unread", () => {
    const { db, a } = setup();
    syncNotifications(db, a, [n("one")], new Date(1000));
    markAllRead(db, a);
    syncNotifications(db, a, [], new Date(2000));
    expect(listNotifications(db, a)).toEqual([]);
    syncNotifications(db, a, [n("one")], new Date(3000));
    const [back] = listNotifications(db, a);
    expect(back.read).toBe(false);
    expect(back.createdAt.getTime()).toBe(3000);
  });

  it("keeps a read one read while it stays true, and marks one at a time", () => {
    const { db, a } = setup();
    syncNotifications(db, a, [n("one"), n("two")], new Date(1000));
    const [first, second] = listNotifications(db, a);
    markRead(db, a, first.id);
    syncNotifications(db, a, [n("one"), n("two")], new Date(2000));
    const after = listNotifications(db, a);
    expect(after.find((x) => x.id === first.id)?.read).toBe(true);
    expect(after.find((x) => x.id === second.id)?.read).toBe(false);
  });

  it("keeps students apart", () => {
    const { db, a, b } = setup();
    syncNotifications(db, a, [n("one")]);
    syncNotifications(db, b, []);
    expect(listNotifications(db, a)).toHaveLength(1);
    expect(listNotifications(db, b)).toEqual([]);
    markAllRead(db, b);
    expect(listNotifications(db, a)[0].read).toBe(false);
  });

  it("deleting one is for good: not listed, not raised again, and only for its owner", () => {
    const { db, a, b } = setup();
    syncNotifications(db, a, [n("one"), n("two")], new Date(1000));
    syncNotifications(db, b, [n("one")], new Date(1000));
    const id = listNotifications(db, a).find((x) => x.title === "one")!.id;
    deleteNotification(db, b, id);
    expect(listNotifications(db, a)).toHaveLength(2);
    deleteNotification(db, a, id);
    expect(listNotifications(db, a).map((x) => x.title)).toEqual(["two"]);
    expect(listNotifications(db, b)).toHaveLength(1);
    expect(syncNotifications(db, a, [n("one"), n("two")], new Date(2000))).toEqual([]);
    syncNotifications(db, a, [], new Date(3000));
    expect(syncNotifications(db, a, [n("one")], new Date(4000))).toHaveLength(0);
    expect(listNotifications(db, a).map((x) => x.title)).toEqual([]);
  });

  it("delete all read takes out only the read ones", () => {
    const { db, a } = setup();
    syncNotifications(db, a, [n("one"), n("two")], new Date(1000));
    markRead(db, a, listNotifications(db, a).find((x) => x.title === "one")!.id);
    deleteAllRead(db, a);
    expect(listNotifications(db, a).map((x) => x.title)).toEqual(["two"]);
  });
});
