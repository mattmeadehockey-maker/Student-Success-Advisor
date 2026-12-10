import { headers } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { clientAddress } from "@/shared/auth/client-ip";
import { limitedFor, recordHit, VISITS } from "@/shared/auth/rate-limit";
import { db } from "@/shared/db/client";
import { looksLikeBot, recordVisit, visitSource } from "@/shared/usage/visits";

const EMPTY = { status: 204, headers: { "Cache-Control": "no-store" } };

/**
 * Counts one visit to a public page (see src/shared/usage/visits.ts). Always answers 204 whether or not it counted,
 * so the page learns nothing; bots, bad input and a flood from one address are quietly ignored.
 */
export async function POST(request: NextRequest) {
  const who = await clientAddress();
  if (limitedFor(VISITS, who) > 0) return new NextResponse(null, EMPTY);
  recordHit(VISITS, who);
  if (looksLikeBot((await headers()).get("user-agent"))) return new NextResponse(null, EMPTY);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new NextResponse(null, EMPTY);
  }
  const { page, ref, referrer } = (body ?? {}) as Record<string, unknown>;
  recordVisit(db, { page, source: visitSource(ref, referrer, request.headers.get("host")) });
  return new NextResponse(null, EMPTY);
}
