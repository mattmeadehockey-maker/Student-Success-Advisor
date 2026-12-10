import { NextResponse, type NextRequest } from "next/server";
import {
  DEMO_EDITED_COOKIE,
  DEMO_FULL_COOKIE,
  DEMO_NEW_COOKIE,
  PEEK_DEMO_COOKIE,
  VISITOR_DEMO_COOKIE,
} from "@/shared/auth/constants";

/**
 * Leaves the demo and goes home: a signed-in student back to their own account, a visitor to the welcome page (with no
 * demo cookie left, "/" sends them there). A prefetch does nothing.
 */
export async function GET(request: NextRequest) {
  if (request.headers.get("next-router-prefetch") || request.headers.get("purpose") === "prefetch")
    return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  const response = new NextResponse(null, { status: 303, headers: { "Cache-Control": "no-store", Location: "/" } });
  for (const name of [PEEK_DEMO_COOKIE, VISITOR_DEMO_COOKIE, DEMO_FULL_COOKIE, DEMO_NEW_COOKIE, DEMO_EDITED_COOKIE])
    response.cookies.delete(name);
  return response;
}
