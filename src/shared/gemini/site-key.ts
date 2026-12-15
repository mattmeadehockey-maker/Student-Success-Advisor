/**
 * The site's own Gemini key: the AI for every account without a key of its own, and for the school library. An admin
 * can make their own saved key the site's key with one click (Owner → Platform), so nobody copies a key around; it is
 * stored encrypted like the other admin keys. Otherwise the HOSTED_GEMINI_API_KEY server setting is used. Pure over the
 * database; the secret key and Google's check are passed in so tests need neither.
 */

import type { Db } from "@/shared/db/connection";
import { connectionToken, isConnected, removeConnection, saveConnection } from "@/shared/connections/store";
import { readGeminiKey } from "@/shared/integrations/gemini-store";
import type { VerifyResult } from "./verify";

export type SiteKeySource = "admin" | "env" | "none";

/** The key the site's AI runs on: the one an admin chose, else the server setting, else none. */
export function siteKeyFrom(db: Db, secretKey: Buffer, envKey: string | undefined | null): string | null {
  return connectionToken(db, "gemini", secretKey) ?? envKey ?? null;
}

export function siteKeySource(db: Db, envKey: string | undefined | null): SiteKeySource {
  return isConnected(db, "gemini") ? "admin" : envKey ? "env" : "none";
}

/**
 * Makes `studentId`'s own saved key the site's key, after Google confirms it works. The key never leaves the server.
 */
export async function adoptAsSiteKey(
  db: Db,
  studentId: string,
  secretKey: Buffer,
  verify: (apiKey: string) => Promise<VerifyResult>,
): Promise<{ ok: boolean; message: string }> {
  const own = readGeminiKey(db, studentId, secretKey);
  if (!own) return { ok: false, message: "You have no Gemini key saved in your own Settings to use." };
  const check = await verify(own);
  if (!check.ok) return { ok: false, message: check.message };
  saveConnection(db, "gemini", own, secretKey);
  return { ok: true, message: "Your key now runs the site's AI for every account without its own key." };
}

/** Goes back to the server setting (HOSTED_GEMINI_API_KEY), if there is one. */
export function stopUsingSiteKey(db: Db): void {
  removeConnection(db, "gemini");
}
