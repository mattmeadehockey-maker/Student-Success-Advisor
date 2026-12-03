import "server-only";
import { headers } from "next/headers";

/**
 * Picks the visitor's address out of an X-Forwarded-For header. Only meaningful behind a proxy that appends
 * the address it saw, and only when TRUST_PROXY=true, because anyone can send this header themselves. With
 * one such proxy in front, the LAST entry is the one it added; earlier entries are whatever the client claimed.
 */
export function addressFrom(forwardedFor: string | null, trustProxy: boolean): string {
  if (!trustProxy || !forwardedFor) return "unknown";
  const parts = forwardedFor
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.at(-1) ?? "unknown";
}

/** The caller's address for rate limiting. Without TRUST_PROXY every visitor shares one "unknown" bucket. */
export async function clientAddress(): Promise<string> {
  const h = await headers();
  return addressFrom(h.get("x-forwarded-for"), process.env.TRUST_PROXY === "true");
}
