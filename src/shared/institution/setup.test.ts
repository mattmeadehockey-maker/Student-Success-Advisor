import { beforeEach, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { openDb, type Db } from "@/shared/db/connection";
import { createAccount } from "@/shared/auth/accounts";
import { connectionInfo, connectionSecret } from "./connections";
import { saveCanvasSettings, saveSsoSettings, saveWorkdaySettings, testWorkday } from "./connection-settings";
import { createInstitution, endInstitutionLicense } from "./institutions";
import { createSetupLink, revokeSetupLinks, institutionForSetupToken } from "./setup-link";

const NOW = new Date("2026-12-13T12:00:00Z");
const KEY = randomBytes(32);
const G = "11111111-2222-3333-4444-555555555555";
let db: Db;
let school: string;
beforeEach(() => {
  db = openDb(":memory:");
  createAccount(db, { username: "boss", email: "boss@example.com", passwordHash: "x" });
  school = createInstitution(db, "Setup College")!.id;
});

describe("setup links", () => {
  it("opens for its own institution until it expires, is revoked, or the license ends", () => {
    const { token } = createSetupLink(db, school, NOW);
    expect(institutionForSetupToken(db, token, NOW)?.id).toBe(school);
    expect(institutionForSetupToken(db, token, new Date(NOW.getTime() + 15 * 86_400_000))).toBeNull();
    expect(institutionForSetupToken(db, "x".repeat(43), NOW)).toBeNull();
    expect(institutionForSetupToken(db, "short", NOW)).toBeNull();
    revokeSetupLinks(db, school);
    expect(institutionForSetupToken(db, token, NOW)).toBeNull();
    const again = createSetupLink(db, school, NOW).token;
    endInstitutionLicense(db, school);
    expect(institutionForSetupToken(db, again, NOW)).toBeNull();
  });
});

describe("connection settings", () => {
  it("validates and stores SSO settings; a blank secret keeps the saved one", () => {
    expect(
      saveSsoSettings(db, school, KEY, { tenantId: "nope", clientId: G, clientSecret: "s", advisorGroupId: "" }).ok,
    ).toBe(false);
    expect(
      saveSsoSettings(db, school, KEY, { tenantId: G, clientId: G, clientSecret: "", advisorGroupId: "" }).ok,
    ).toBe(false);
    expect(
      saveSsoSettings(db, school, KEY, { tenantId: G, clientId: G, clientSecret: "s3", advisorGroupId: "" }).ok,
    ).toBe(true);
    expect(saveSsoSettings(db, school, KEY, { tenantId: G, clientId: G, clientSecret: "", advisorGroupId: G }).ok).toBe(
      true,
    );
    expect(connectionSecret(db, school, "sso", KEY)).toBe("s3");
  });

  it("accepts only an https Canvas address", () => {
    expect(saveCanvasSettings(db, school, KEY, { baseUrl: "http://x.instructure.com" }).ok).toBe(false);
    expect(saveCanvasSettings(db, school, KEY, { baseUrl: "https://x.instructure.com/courses" }).ok).toBe(true);
    expect(connectionInfo(db, school, "canvas")?.config.baseUrl).toBe("https://x.instructure.com");
  });

  it("accepts only a Workday https address, and tests it without exposing the secret", async () => {
    const base = { username: "isu", password: "pw", studentParam: "" };
    expect(saveWorkdaySettings(db, school, KEY, { ...base, reportUrl: "https://evil.example.com/r" }).ok).toBe(false);
    expect(saveWorkdaySettings(db, school, KEY, { ...base, reportUrl: "http://wd5.myworkday.com/r" }).ok).toBe(false);
    expect(
      saveWorkdaySettings(db, school, KEY, { ...base, reportUrl: "https://wd5-services1.myworkday.com/ccx/r?x=1" }).ok,
    ).toBe(true);
    expect(JSON.stringify(connectionInfo(db, school, "workday"))).not.toContain("pw");
    let seen = "";
    const ok = await testWorkday(db, school, KEY, (async (u: URL) => {
      seen = String(u);
      return new Response("{}", { status: 200 });
    }) as unknown as typeof fetch);
    expect(ok.ok).toBe(true);
    expect(seen).toContain("format=json");
    expect(connectionInfo(db, school, "workday")?.status).toBe("ok");
    const refused = await testWorkday(
      db,
      school,
      KEY,
      (async () => new Response("no", { status: 401 })) as unknown as typeof fetch,
    );
    expect(refused.ok).toBe(false);
    expect(connectionInfo(db, school, "workday")?.status).toBe("failed");
  });
});
