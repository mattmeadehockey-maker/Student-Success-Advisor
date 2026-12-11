/**
 * Keys an admin pastes into Admin (Fly, Resend), kept encrypted in `site_settings` with the same key file as the other
 * secrets. A saved key can be replaced or removed but never shown again. Takes the key as an argument so tests can
 * run it on an in-memory database.
 */

import { eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { siteSettings } from "@/shared/db/schema";
import { decryptSecret, encryptSecret } from "@/shared/secrets/crypto";

export const PROVIDERS = ["fly", "resend", "gemini"] as const;
export type Provider = (typeof PROVIDERS)[number];

const keyName = (p: Provider) => `conn:${p}`;
const APP_KEY = "conn:fly_app";

function read(db: Db, key: string): string | null {
  return db.select({ v: siteSettings.value }).from(siteSettings).where(eq(siteSettings.key, key)).get()?.v ?? null;
}

function write(db: Db, key: string, value: string) {
  db.insert(siteSettings)
    .values({ key, value })
    .onConflictDoUpdate({ target: siteSettings.key, set: { value, updatedAt: new Date() } })
    .run();
}

export function saveConnection(db: Db, provider: Provider, token: string, secretKey: Buffer): void {
  write(db, keyName(provider), encryptSecret(token.trim(), secretKey));
}

export function removeConnection(db: Db, provider: Provider): void {
  db.delete(siteSettings)
    .where(eq(siteSettings.key, keyName(provider)))
    .run();
}

export function connectionToken(db: Db, provider: Provider, secretKey: Buffer): string | null {
  const blob = read(db, keyName(provider));
  return blob ? decryptSecret(blob, secretKey) : null;
}

export const isConnected = (db: Db, provider: Provider) => read(db, keyName(provider)) !== null;

/** The Fly app's name: what the admin saved, else the one Fly tells the running machine, else "ssadvisor". */
export function flyAppName(db: Db, env: Record<string, string | undefined> = process.env): string {
  return read(db, APP_KEY) ?? env.FLY_APP_NAME ?? "ssadvisor";
}

export function setFlyAppName(db: Db, name: string): void {
  write(db, APP_KEY, name.trim());
}
