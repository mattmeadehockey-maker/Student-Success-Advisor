/**
 * Rules for the addresses the server fetches on a student's behalf (the Canvas site and the calendar feed).
 * The server holds secrets and may sit next to other services, so on a real deployment it must never be
 * pointed at itself or at a private network, and must never use plain http. Local development keeps the
 * old allowance (an http test server on localhost) because nothing sensitive is reachable there.
 *
 * The link checks in paste.ts catch addresses typed as IP literals or `localhost`. This catches the
 * rest: a normal-looking name that resolves to a private address. One gap remains: the name is looked up
 * here and again by fetch, so a hostile DNS server could answer differently the second time. Closing it
 * means pinning the connection to the checked address; not done, because the attacker would also need a
 * Canvas-looking name, a token that works there, and a private service worth reading.
 */

import dns from "node:dns/promises";
import net from "node:net";
import { CanvasError } from "./errors";

/** Plain http to localhost, for a local test server. Never in a production build. */
export const allowLocalHttp = () => process.env.NODE_ENV !== "production";

export function isLocalDevHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1";
}

/** True for loopback, private, link-local, shared (CGNAT), multicast and other non-public addresses. */
export function isPrivateAddress(address: string): boolean {
  const ip = address.replace(/^\[|\]$/g, "").toLowerCase();
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  if (net.isIPv6(ip)) {
    if (ip === "::" || ip === "::1") return true;
    const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    const first = parseInt(ip.split(":")[0] || "0", 16);
    return (first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80 || (first & 0xff00) === 0xff00;
  }
  return true; // not an address we understand: refuse
}

export type Lookup = (hostname: string) => Promise<string[]>;

const realLookup: Lookup = async (hostname) => (await dns.lookup(hostname, { all: true })).map((a) => a.address);

/** Refuses a host that resolves to anything non-public. Messages never include the address or host. */
export async function assertPublicHost(hostname: string, lookup: Lookup = realLookup): Promise<void> {
  if (allowLocalHttp()) return;
  let addresses: string[];
  try {
    addresses = net.isIP(hostname) ? [hostname] : await lookup(hostname);
  } catch {
    throw new CanvasError("Couldn't find that address. Check the link in Settings → Links & API connectors.");
  }
  if (addresses.length === 0 || addresses.some(isPrivateAddress))
    throw new CanvasError("That address isn't a public Canvas site. Use the address from your school's Canvas.");
}
