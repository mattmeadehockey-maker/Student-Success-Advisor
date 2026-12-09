import { randomBytes } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { openDb } from "@/shared/db/connection";
import { flyMachines, flyRestart, resendStatus } from "./providers";
import { connectionToken, flyAppName, isConnected, removeConnection, saveConnection } from "./store";

vi.mock("server-only", () => ({}));

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("saved keys", () => {
  it("are stored encrypted, read back, and removed", () => {
    const db = openDb(":memory:");
    const key = randomBytes(32);
    expect(isConnected(db, "fly")).toBe(false);
    saveConnection(db, "fly", " FlyV1 secret-token ", key);
    expect(isConnected(db, "fly")).toBe(true);
    expect(connectionToken(db, "fly", key)).toBe("FlyV1 secret-token");
    const raw = db.$client.prepare("select value from site_settings where key = 'conn:fly'").get() as { value: string };
    expect(raw.value).not.toContain("secret-token");
    expect(connectionToken(db, "fly", randomBytes(32))).toBeNull();
    removeConnection(db, "fly");
    expect(isConnected(db, "fly")).toBe(false);
    expect(flyAppName(db, { FLY_APP_NAME: "myapp" })).toBe("myapp");
  });
});

describe("Fly", () => {
  it("lists machines in plain terms and explains a refused key without echoing it", async () => {
    const ok = vi
      .fn()
      .mockResolvedValue(json([{ id: "abc123", state: "started", region: "iad", updated_at: "2026-12-08" }]));
    const r = await flyMachines("tok", "ssadvisor", ok as unknown as typeof fetch);
    expect(r).toEqual({
      ok: true,
      machines: [{ id: "abc123", state: "started", region: "iad", updatedAt: "2026-12-08" }],
    });
    const denied = vi.fn().mockResolvedValue(json({}, 401));
    const bad = await flyMachines("tok-secret", "ssadvisor", denied as unknown as typeof fetch);
    expect(bad.ok).toBe(false);
    expect(JSON.stringify(bad)).not.toContain("tok-secret");
    expect((await flyMachines("t", "bad app!", ok as unknown as typeof fetch)).ok).toBe(false);
  });

  it("restarts each machine with a POST", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(json([{ id: "abc123", state: "started" }]))
      .mockResolvedValueOnce(json({}));
    const r = await flyRestart("tok", "ssadvisor", f as unknown as typeof fetch);
    expect(r.ok).toBe(true);
    expect(f.mock.calls[1][0]).toContain("/machines/abc123/restart");
    expect(f.mock.calls[1][1].method).toBe("POST");
  });
});

describe("Resend", () => {
  it("reports domains and bounces, and says a sending-only key is not enough", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(json({ data: [{ name: "example.com", status: "verified" }] }))
      .mockResolvedValueOnce(json({ data: [{ last_event: "delivered" }, { last_event: "bounced" }] }));
    const r = await resendStatus("key", f as unknown as typeof fetch);
    expect(r).toEqual({
      ok: true,
      domains: [{ name: "example.com", status: "verified" }],
      recent: { total: 2, bounced: 1, complained: 0 },
    });
    const denied = vi.fn().mockResolvedValue(json({}, 401));
    const bad = await resendStatus("key", denied as unknown as typeof fetch);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.message).toContain("full-access");
  });
});
