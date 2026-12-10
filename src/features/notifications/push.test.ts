import { beforeEach, describe, expect, it } from "vitest";
import { createAccount } from "@/shared/auth/accounts";
import { openDb, type Db } from "@/shared/db/connection";
import { pushSubscriptions } from "@/shared/db/schema";
import type { DueNotification } from "./due";
import {
  listSubscriptions,
  pushNew,
  pushable,
  removeSubscription,
  saveSubscription,
  setSubscriptionKinds,
  type PushMessage,
  type PushSender,
} from "./push";
import { saveEventNotification, syncNotifications } from "./store";

let db: Db;
let n = 0;
beforeEach(() => {
  db = openDb(":memory:");
  n = 0;
});

function student() {
  n++;
  const made = createAccount(db, { username: `u${n}`, email: `u${n}@x.test`, passwordHash: "x" });
  if (!made.ok) throw new Error(made.message);
  return made.studentId;
}
const note = (key: string, kind: DueNotification["kind"]): DueNotification => ({
  key,
  kind,
  title: `T ${key}`,
  body: "B",
  href: "/courses/1",
});
const dev = (id: string) => ({ endpoint: `https://push.example/${id}`, p256dh: "p", auth: "a" });

function recorder(result: boolean | "throw" = true) {
  const sent: { endpoint: string; message: PushMessage }[] = [];
  const send: PushSender = async (sub, message) => {
    if (result === "throw") throw new Error("network");
    sent.push({ endpoint: sub.endpoint, message });
    return result;
  };
  return { sent, send };
}

describe("pushable", () => {
  it("never pushes transcript reminders, and for grades only a posted score", () => {
    const all = ["grade", "deadline", "canvas"] as const;
    expect(pushable(note("transcript:x", "transcript"), all)).toBe(false);
    expect(pushable(note("grade:c1", "grade"), all)).toBe(false);
    expect(pushable(note("score:c1", "grade"), all)).toBe(true);
    expect(pushable(note("deadline:a", "deadline"), all)).toBe(true);
    expect(pushable(note("deadline:a", "deadline"), ["grade"])).toBe(false);
  });
});

describe("pushNew", () => {
  it("sends the notification's own words to a device that asked, to nobody else", async () => {
    const a = student();
    const b = student();
    saveSubscription(db, a, dev("a"), ["grade", "deadline", "canvas"]);
    saveSubscription(db, b, dev("b"), ["grade", "deadline", "canvas"]);
    const { sent, send } = recorder();
    await pushNew(db, a, [note("deadline:x", "deadline")], send);
    expect(sent).toEqual([
      {
        endpoint: dev("a").endpoint,
        message: { title: "T deadline:x", body: "B", url: "/courses/1", tag: "deadline:x" },
      },
    ]);
  });

  it("respects the kinds a device chose", async () => {
    const a = student();
    saveSubscription(db, a, dev("a"), ["canvas"]);
    const { sent, send } = recorder();
    await pushNew(db, a, [note("deadline:x", "deadline"), note("canvas:err", "canvas")], send);
    expect(sent.map((s) => s.message.tag)).toEqual(["canvas:err"]);
    setSubscriptionKinds(db, a, dev("a").endpoint, ["deadline"]);
    expect(listSubscriptions(db, a)[0].kinds).toEqual(["deadline"]);
  });

  it("removes a subscription the push service reports gone, and survives a failing one", async () => {
    const a = student();
    saveSubscription(db, a, dev("a"), ["deadline"]);
    await pushNew(db, a, [note("deadline:x", "deadline")], recorder(false).send);
    expect(db.select().from(pushSubscriptions).all()).toEqual([]);
    saveSubscription(db, a, dev("a"), ["deadline"]);
    await expect(pushNew(db, a, [note("deadline:x", "deadline")], recorder("throw").send)).resolves.toBe(0);
    expect(db.select().from(pushSubscriptions).all()).toHaveLength(1);
  });

  it("sends at most three per pass and nothing without a device", async () => {
    const a = student();
    const many = [1, 2, 3, 4, 5].map((i) => note(`deadline:${i}`, "deadline"));
    const none = recorder();
    await pushNew(db, a, many, none.send);
    expect(none.sent).toEqual([]);
    saveSubscription(db, a, dev("a"), ["deadline"]);
    const { sent, send } = recorder();
    await pushNew(db, a, many, send);
    expect(sent).toHaveLength(3);
  });
});

describe("devices", () => {
  it("one student's remove or change never touches another's device", () => {
    const a = student();
    const b = student();
    saveSubscription(db, a, dev("a"), ["grade"]);
    removeSubscription(db, b, dev("a").endpoint);
    setSubscriptionKinds(db, b, dev("a").endpoint, ["canvas"]);
    expect(listSubscriptions(db, a)).toEqual([{ endpoint: dev("a").endpoint, kinds: ["grade"] }]);
    expect(listSubscriptions(db, b)).toEqual([]);
  });

  it("the same endpoint moves to whoever registers it last", () => {
    const a = student();
    const b = student();
    saveSubscription(db, a, dev("x"), ["grade"]);
    saveSubscription(db, b, dev("x"), ["canvas"]);
    expect(listSubscriptions(db, a)).toEqual([]);
    expect(listSubscriptions(db, b)).toEqual([{ endpoint: dev("x").endpoint, kinds: ["canvas"] }]);
  });
});

describe("what counts as new", () => {
  it("syncNotifications returns only notifications new to the student, or back after being resolved", () => {
    const a = student();
    const d = note("deadline:1", "deadline");
    expect(syncNotifications(db, a, [d]).map((x) => x.key)).toEqual(["deadline:1"]);
    expect(syncNotifications(db, a, [d])).toEqual([]);
    syncNotifications(db, a, []);
    expect(syncNotifications(db, a, [d]).map((x) => x.key)).toEqual(["deadline:1"]);
  });

  it("saveEventNotification says whether it saved a new one", () => {
    const a = student();
    expect(saveEventNotification(db, a, note("score:c1", "grade"))).toBe(true);
    expect(saveEventNotification(db, a, note("score:c1", "grade"))).toBe(false);
  });
});
