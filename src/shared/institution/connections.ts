/**
 * An institution's connection settings (school_connections): one row per kind, non-secret config as JSON, the secret
 * encrypted with the app's secret key. Reads never return a secret to the browser; callers decide what to expose.
 * No Next imports, so tests use an in-memory database.
 */

import { and, eq } from "drizzle-orm";
import { institutionConnections, INSTITUTION_CONNECTION_KINDS } from "@/shared/db/schema";
import { decryptSecret, encryptSecret } from "@/shared/secrets/crypto";
import type { Conn } from "@/shared/semesters/semesters";

export type ConnectionKind = (typeof INSTITUTION_CONNECTION_KINDS)[number];
export type ConnectionStatus = "untested" | "ok" | "failed";

export interface ConnectionInfo {
  kind: ConnectionKind;
  config: Record<string, unknown>;
  secretSet: boolean;
  status: ConnectionStatus;
  lastCheckedAt: Date | null;
}

function row(db: Conn, institutionId: string, kind: ConnectionKind) {
  return db
    .select()
    .from(institutionConnections)
    .where(and(eq(institutionConnections.institutionId, institutionId), eq(institutionConnections.kind, kind)))
    .get();
}

function parse(json: string | null): Record<string, unknown> {
  try {
    const v = json ? JSON.parse(json) : {};
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** What is stored, without the secret. */
export function connectionInfo(db: Conn, institutionId: string, kind: ConnectionKind): ConnectionInfo | null {
  const r = row(db, institutionId, kind);
  return r
    ? {
        kind,
        config: parse(r.configJson),
        secretSet: !!r.secretEnc,
        status: r.status,
        lastCheckedAt: r.lastCheckedAt,
      }
    : null;
}

/** The decrypted secret, or null if none is stored or it cannot be decrypted with this key. */
export function connectionSecret(db: Conn, institutionId: string, kind: ConnectionKind, key: Buffer): string | null {
  const r = row(db, institutionId, kind);
  return r?.secretEnc ? decryptSecret(r.secretEnc, key) : null;
}

/**
 * Saves a connection. `secret` undefined keeps the stored one, null removes it. Any change resets the status to
 * "untested" until the connection is checked again.
 */
export function saveInstitutionConnection(
  db: Conn,
  institutionId: string,
  kind: ConnectionKind,
  input: { config?: Record<string, unknown>; secret?: string | null },
  key: Buffer,
): void {
  const existing = row(db, institutionId, kind);
  const configJson = input.config !== undefined ? JSON.stringify(input.config) : (existing?.configJson ?? null);
  const secretEnc =
    input.secret === undefined
      ? (existing?.secretEnc ?? null)
      : input.secret === null
        ? null
        : encryptSecret(input.secret, key);
  db.insert(institutionConnections)
    .values({ institutionId, kind, configJson, secretEnc, status: "untested" })
    .onConflictDoUpdate({
      target: [institutionConnections.institutionId, institutionConnections.kind],
      set: { configJson, secretEnc, status: "untested", lastCheckedAt: null },
    })
    .run();
}

export function setConnectionStatus(
  db: Conn,
  institutionId: string,
  kind: ConnectionKind,
  status: ConnectionStatus,
  now: Date = new Date(),
): void {
  db.update(institutionConnections)
    .set({ status, lastCheckedAt: now })
    .where(and(eq(institutionConnections.institutionId, institutionId), eq(institutionConnections.kind, kind)))
    .run();
}

export function removeInstitutionConnection(db: Conn, institutionId: string, kind: ConnectionKind): void {
  db.delete(institutionConnections)
    .where(and(eq(institutionConnections.institutionId, institutionId), eq(institutionConnections.kind, kind)))
    .run();
}
