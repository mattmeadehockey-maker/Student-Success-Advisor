import { NextResponse, type NextRequest } from "next/server";
import { PEEK_DEMO_COOKIE } from "@/shared/auth/constants";

/** Ends the demo a signed-in student was looking around and sends them home. A prefetch does nothing. */
export async function GET(request: NextRequest) {
  if (request.headers.get("next-router-prefetch") || request.headers.get("purpose") === "prefetch")
    return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  const response = new NextResponse(null, { status: 303, headers: { "Cache-Control": "no-store", Location: "/" } });
  response.cookies.delete(PEEK_DEMO_COOKIE);
  return response;
}
