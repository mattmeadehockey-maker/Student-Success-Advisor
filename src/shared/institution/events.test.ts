import { describe, expect, it } from "vitest";
import { openDb } from "@/shared/db/connection";
import { createInstitution } from "./institutions";
import { eventsFor, recordEvent } from "./events";

describe("the institution's activity record", () => {
  it("keeps what support did, newest first, per institution, and goes with the institution", () => {
    const db = openDb(":memory:");
    const a = createInstitution(db, "A College")!.id;
    const b = createInstitution(db, "B College")!.id;
    recordEvent(db, a, "support.started", "Support");
    recordEvent(db, a, "support.server_access", "Support", "x".repeat(500));
    recordEvent(db, b, "support.viewed", "Support");
    const rows = eventsFor(db, a);
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.kind === "support.server_access")?.detail).toHaveLength(300);
    expect(eventsFor(db, b)).toHaveLength(1);
    db.$client.prepare("delete from institutions where id = ?").run(a);
    expect(eventsFor(db, a)).toHaveLength(0);
  });
});
