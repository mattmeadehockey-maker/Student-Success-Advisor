import { describe, expect, it } from "vitest";
import { demoSettingsAccess } from "./demo-settings";

describe("demoSettingsAccess", () => {
  it("opens the safe pages, explains the connection pages and closes the rest", () => {
    expect(demoSettingsAccess("/settings")).toBe("open");
    expect(demoSettingsAccess("/settings/grading")).toBe("open");
    expect(demoSettingsAccess("/settings/account/")).toBe("open");
    for (const p of ["/settings/canvas", "/settings/ai", "/settings/uploads"])
      expect(demoSettingsAccess(p)).toBe("explain");
    for (const p of ["/settings/privacy", "/settings/data", "/settings/connections", "/settings/courses/abc"])
      expect(demoSettingsAccess(p)).toBe("closed");
  });
});
