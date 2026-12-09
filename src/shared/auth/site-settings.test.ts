import { describe, expect, it } from "vitest";
import { openDb } from "@/shared/db/connection";
import { checkMonitorLink, monitorLink, setMonitorLink } from "./site-settings";

describe("the external monitor link", () => {
  it("is empty until the owner saves one, then returns it, then can be cleared", () => {
    const db = openDb(":memory:");
    expect(monitorLink(db)).toBeNull();
    setMonitorLink(db, "https://stats.uptimerobot.com/abc123");
    expect(monitorLink(db)).toBe("https://stats.uptimerobot.com/abc123");
    setMonitorLink(db, "https://betterstack.com/team/1/monitors/2");
    expect(monitorLink(db)).toBe("https://betterstack.com/team/1/monitors/2");
    setMonitorLink(db, null);
    expect(monitorLink(db)).toBeNull();
  });

  it("accepts a plain https link and an empty box, and refuses everything else", () => {
    expect(checkMonitorLink("  https://example.com/status  ")).toEqual({ ok: true, url: "https://example.com/status" });
    expect(checkMonitorLink("")).toEqual({ ok: true, url: null });
    for (const bad of [
      "http://example.com",
      "javascript:alert(1)",
      "ftp://example.com",
      "example.com",
      "https://user:pw@example.com",
      `https://example.com/${"a".repeat(300)}`,
    ])
      expect(checkMonitorLink(bad).ok, bad).toBe(false);
  });

  it("never returns a stored value that isn't a safe link", () => {
    const db = openDb(":memory:");
    db.$client
      .prepare("insert into site_settings (key, value, updated_at) values ('monitor_url', 'javascript:alert(1)', 0)")
      .run();
    expect(monitorLink(db)).toBeNull();
  });
});

describe("the support contacts text", () => {
  it("is the default until the owner writes their own, then theirs, then the default again", async () => {
    const { DEFAULT_SUPPORT_TEXT, setSupportText, supportText, supportTextIsCustom } = await import("./site-settings");
    const db = openDb(":memory:");
    expect(supportText(db)).toBe(DEFAULT_SUPPORT_TEXT);
    expect(DEFAULT_SUPPORT_TEXT).toContain("988");
    expect(supportTextIsCustom(db)).toBe(false);
    setSupportText(db, "Babson Counseling: 781-555-0100. Crisis line: 988.");
    expect(supportText(db)).toBe("Babson Counseling: 781-555-0100. Crisis line: 988.");
    expect(supportTextIsCustom(db)).toBe(true);
    setSupportText(db, null);
    expect(supportText(db)).toBe(DEFAULT_SUPPORT_TEXT);
  });

  it("is cleaned and limited when saved", async () => {
    const { checkSupportText } = await import("./site-settings");
    expect(checkSupportText("  ")).toEqual({ ok: true, text: null });
    expect(checkSupportText("Call <b>us</b>")).toEqual({ ok: true, text: "Call bus/b" });
    expect(checkSupportText("x".repeat(601)).ok).toBe(false);
  });
});
