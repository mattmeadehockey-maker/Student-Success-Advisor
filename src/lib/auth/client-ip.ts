import "server-only";
import { headers } from "next/headers";

/**
 * Picks the visitor's address out of the request headers for rate limiting. The headers are only believable
 * when a proxy we trust sets them, so this is off unless TRUST_PROXY says which proxy that is:
 *
 *   fly    the app runs on Fly.io. Fly's edge sets Fly-Client-IP itself, so that header is used.
 *   true   exactly one reverse proxy in front that appends to X-Forwarded-For: the LAST entry is the one it
 *          added; earlier entries are whatever the client claimed.
 *   other  (unset) headers are ignored and every visitor shares one "unknown" address.
 */
export function addressFrom(h: { get(name: string): string | null }, trust: string | undefined): string {
  const mode = (trust ?? "").trim().toLowerCase();
  if (mode === "fly") return h.get("fly-client-ip")?.trim() || "unknown";
  if (mode === "true") {
    const parts = (h.get("x-forwarded-for") ?? "")
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    return parts.at(-1) ?? "unknown";
  }
  return "unknown";
}

export async function clientAddress(): Promise<string> {
  return addressFrom(await headers(), process.env.TRUST_PROXY);
}
