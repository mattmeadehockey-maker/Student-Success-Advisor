import { NextResponse, type NextRequest } from "next/server";
import { clientAddress } from "@/shared/auth/client-ip";
import { FEED_FETCHES, FEED_GUESSES, limitedFor, recordHit } from "@/shared/auth/rate-limit";
import { db } from "@/shared/db/client";
import { feedEvents, studentForToken } from "@/shared/feed/feed";
import { buildIcs } from "@/shared/feed/ics";
import { recordUse } from "@/shared/usage/usage";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * A student's private calendar feed, /feeds/<token>.ics. The proxy skips paths with a dot, so there is no session: the
 * token in the address is the only key. An unknown or revoked token gets a plain 404 (and a few wrong guesses from one
 * address slow it down); a live one is limited per link so a misbehaving calendar app can't hammer the database.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const raw = (await params).token;
  const token = raw.endsWith(".ics") ? raw.slice(0, -4) : raw;
  const who = await clientAddress();
  if (limitedFor(FEED_GUESSES, who) > 0) return new NextResponse("Too many tries.", { status: 429, headers: NO_STORE });

  const found = studentForToken(db, token);
  if (!found) {
    recordHit(FEED_GUESSES, who);
    return new NextResponse("Not found.", { status: 404, headers: NO_STORE });
  }
  if (limitedFor(FEED_FETCHES, found.hash) > 0)
    return new NextResponse("Too many requests for this calendar.", { status: 429, headers: NO_STORE });
  recordHit(FEED_FETCHES, found.hash);

  const now = new Date();
  recordUse(db, found.studentId, "calendar-feed");
  return new NextResponse(buildIcs(feedEvents(db, found.studentId, now), now), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="student-success-advisor.ics"',
      ...NO_STORE,
    },
  });
}
