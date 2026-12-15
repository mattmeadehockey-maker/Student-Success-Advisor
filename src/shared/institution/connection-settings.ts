/**
 * Saving and checking an institution's connection settings. Shared by the admin page and the IT setup link, so both apply
 * the same checks. No Next imports; the network is passed in so tests do not call out.
 */

import type { Db } from "@/shared/db/connection";
import { connectionInfo, saveInstitutionConnection, setConnectionStatus } from "./connections";
import { isGuid } from "./sso/oidc";

export type SettingsResult = { ok: boolean; message: string };

const bad = (message: string): SettingsResult => ({ ok: false, message });
const GUID_HINT = "a code like 1111aaaa-22bb-33cc-44dd-555555eeeeee";

export function saveSsoSettings(
  db: Db,
  institutionId: string,
  key: Buffer,
  input: { tenantId: string; clientId: string; clientSecret: string; advisorGroupId: string },
): SettingsResult {
  const tenantId = input.tenantId.trim();
  const clientId = input.clientId.trim();
  const group = input.advisorGroupId.trim();
  if (!isGuid(tenantId)) return bad(`The directory (tenant) id is ${GUID_HINT}.`);
  if (!isGuid(clientId)) return bad(`The application (client) id is ${GUID_HINT}.`);
  if (group && !isGuid(group)) return bad("The advisor group id must be a code like the others, or blank.");
  const secret = input.clientSecret.trim();
  if (!secret && !connectionInfo(db, institutionId, "sso")?.secretSet)
    return bad("Paste the client secret value from the app registration.");
  saveInstitutionConnection(
    db,
    institutionId,
    "sso",
    { config: { tenantId, clientId, ...(group ? { advisorGroupId: group } : {}) }, ...(secret ? { secret } : {}) },
    key,
  );
  return { ok: true, message: "Saved. It turns green after the first successful school sign-in." };
}

export function saveCanvasSettings(
  db: Db,
  institutionId: string,
  key: Buffer,
  input: { baseUrl: string },
): SettingsResult {
  let url: URL;
  try {
    url = new URL(input.baseUrl.trim());
  } catch {
    return bad("Enter the Canvas address, like https://school.instructure.com.");
  }
  if (url.protocol !== "https:") return bad("The Canvas address must start with https://.");
  saveInstitutionConnection(db, institutionId, "canvas", { config: { baseUrl: url.origin } }, key);
  setConnectionStatus(db, institutionId, "canvas", "ok");
  return { ok: true, message: "Saved. Students from this institution start with this Canvas site filled in." };
}

export function saveWorkdaySettings(
  db: Db,
  institutionId: string,
  key: Buffer,
  input: { reportUrl: string; username: string; password: string; studentParam: string },
): SettingsResult {
  let url: URL;
  try {
    url = new URL(input.reportUrl.trim());
  } catch {
    return bad("Enter the report's web address.");
  }
  if (url.protocol !== "https:") return bad("The report address must start with https://.");
  if (!/\.(myworkday|workday)\.com$|\.myworkdaysite\.com$/i.test(url.hostname))
    return bad("That doesn't look like a Workday address (it should end in myworkday.com).");
  const username = input.username.trim();
  const param = input.studentParam.trim() || "Student";
  if (!username) return bad("Enter the integration user's name.");
  const password = input.password;
  if (!password && !connectionInfo(db, institutionId, "workday")?.secretSet)
    return bad("Enter the integration user's password.");
  saveInstitutionConnection(
    db,
    institutionId,
    "workday",
    {
      config: { reportUrl: url.origin + url.pathname, username, studentParam: param },
      ...(password ? { secret: password } : {}),
    },
    key,
  );
  return { ok: true, message: "Saved. Use Test connection to check it." };
}

/**
 * Checks the Workday report answers to the integration user. Sends one GET with no student, never follows a redirect,
 * and reports only whether it worked, never the response body.
 */
export async function testWorkday(
  db: Db,
  institutionId: string,
  key: Buffer,
  fetcher: typeof fetch = fetch,
): Promise<SettingsResult> {
  const info = connectionInfo(db, institutionId, "workday");
  const { connectionSecret } = await import("./connections");
  const password = connectionSecret(db, institutionId, "workday", key);
  const reportUrl = String(info?.config.reportUrl ?? "");
  const username = String(info?.config.username ?? "");
  if (!info || !password || !reportUrl || !username) return bad("Save the Workday settings first.");
  const url = new URL(reportUrl);
  url.searchParams.set("format", "json");
  try {
    const res = await fetcher(url, {
      method: "GET",
      headers: {
        Authorization: `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`,
        Accept: "application/json",
      },
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 401 || res.status === 403) {
      setConnectionStatus(db, institutionId, "workday", "failed");
      return bad("Workday refused the integration user. Check its name, password and that it can run this report.");
    }
    if (!res.ok && res.status !== 400) {
      setConnectionStatus(db, institutionId, "workday", "failed");
      return bad(`Workday answered with an error (${res.status}).`);
    }
    // 400 usually means the report wants a student prompt, which proves the user got in.
    setConnectionStatus(db, institutionId, "workday", "ok");
    return { ok: true, message: "Workday accepted the integration user." };
  } catch {
    setConnectionStatus(db, institutionId, "workday", "failed");
    return bad("Workday could not be reached.");
  }
}
