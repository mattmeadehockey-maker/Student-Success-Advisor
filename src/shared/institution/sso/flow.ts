import "server-only";
import { db } from "@/shared/db/client";
import { getSecretKey } from "@/shared/secrets/key";
import { connectionInfo, connectionSecret } from "../connections";
import { isGuid, type EntraConfig } from "./oidc";

/** The saved Entra settings for an institution, or null when incomplete. The secret stays on the server. */
export function entraSettings(institutionId: string): { cfg: EntraConfig; clientSecret: string } | null {
  const info = connectionInfo(db, institutionId, "sso");
  const clientSecret = connectionSecret(db, institutionId, "sso", getSecretKey());
  const tenantId = String(info?.config.tenantId ?? "");
  const clientId = String(info?.config.clientId ?? "");
  if (!info || !clientSecret || !isGuid(tenantId) || !isGuid(clientId)) return null;
  return { cfg: { tenantId, clientId }, clientSecret };
}

export const SSO_COOKIE = "ssa_sso";
export const redirectUri = () => `${(process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "")}/sso/callback`;
