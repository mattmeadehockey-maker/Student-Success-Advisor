import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { openDb } from "@/shared/db/connection";
import { eq } from "drizzle-orm";
import { createAccount } from "@/shared/auth/accounts";
import { accounts } from "@/shared/db/schema";
import type { EmailMessage } from "@/shared/email/send";
import { adminEmails, sendUrgentAlerts } from "./alerts";
import type { Tile } from "./status";

const tile = (key: Tile["key"], level: Tile["level"]): Tile => ({
  key,
  label: key,
  level,
  headline: "h",
  hint: "do x",
});
const NOW = new Date("2026-12-08T12:00:00Z");

function setup() {
  const db = openDb(":memory:");
  const make = (name: string) => {
    const r = createAccount(db, { username: name, email: `${name}@example.com`, passwordHash: "x" });
    if (!r.ok) throw new Error(r.message);
    return r;
  };
  make("boss"); // the first account is the admin
  make("kid");
  const off = make("off");
  db.update(accounts).set({ isOwner: true, disabledAt: NOW }).where(eq(accounts.id, off.accountId)).run();
  const sent: EmailMessage[] = [];
  const send = async (m: EmailMessage) => {
    sent.push(m);
    return { ok: true } as const;
  };
  return { db, sent, send };
}

describe("urgent alerts", () => {
  it("emails only active admins", () => {
    expect(adminEmails(setup().db)).toEqual(["boss@example.com"]);
  });

  it("sends nothing when nothing is red, or only a non-urgent tile is", async () => {
    const { db, sent, send } = setup();
    expect(await sendUrgentAlerts(db, [tile("backups", "warn"), tile("sync", "bad")], send, "https://x", NOW)).toBe(0);
    expect(sent).toHaveLength(0);
  });

  it("sends one email for the red problems, then not again the same day", async () => {
    const { db, sent, send } = setup();
    const tiles = [tile("backups", "bad"), tile("disk", "bad"), tile("errors", "good")];
    expect(await sendUrgentAlerts(db, tiles, send, "https://x", NOW)).toBe(1);
    expect(sent[0].to).toBe("boss@example.com");
    expect(sent[0].subject).toContain("backups");
    expect(await sendUrgentAlerts(db, tiles, send, "https://x", NOW)).toBe(0);
    // next day it tries again
    expect(await sendUrgentAlerts(db, tiles, send, "https://x", new Date("2026-12-09T12:00:00Z"))).toBe(1);
  });

  it("tries again later when the send fails", async () => {
    const { db } = setup();
    const tiles = [tile("disk", "bad")];
    expect(await sendUrgentAlerts(db, tiles, async () => ({ ok: false, message: "no" }), "https://x", NOW)).toBe(0);
    const { sent, send } = setup();
    void sent;
    expect(await sendUrgentAlerts(db, tiles, send, "https://x", NOW)).toBe(1);
  });
});
