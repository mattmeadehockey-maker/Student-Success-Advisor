import { NextResponse, type NextRequest } from "next/server";
import { PEEK_DEMO_COOKIE, VISITOR_DEMO_COOKIE } from "@/shared/auth/constants";
import {
  VISITOR_DEMO_COOKIE_MAX_AGE_S,
  peekDemoStudent,
  startVisitorDemo,
  visitorDemoStudent,
} from "@/shared/data/demo";
import { clientAddress } from "@/shared/auth/client-ip";
import { DEMO_STARTS, limitedFor, recordHit } from "@/shared/auth/rate-limit";
import { currentSession } from "@/shared/auth/session";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Opens a read-only demo for someone who isn't signed in: seeds a fake student, remembers it in a cookie for a day and
 * sends the visitor to the Gradebook. Anyone already signed in goes to their own app, and someone who already has a
 * demo gets the same one back. Open without a session (src/proxy.ts), so it limits how many demos one address opens.
 */
export async function GET(request: NextRequest) {
  // A link prefetch is not a visitor: don't seed anything for it.
  if (request.headers.get("next-router-prefetch") || request.headers.get("purpose") === "prefetch")
    return new NextResponse(null, { status: 204, headers: NO_STORE });

  // A relative Location keeps the host the visitor used, so the cookie set below comes back on the next request.
  const go = (path: string) => new NextResponse(null, { status: 303, headers: { ...NO_STORE, Location: path } });
  if (await currentSession()) {
    // A signed-in student asking to look around (the setup's "Look around a demo" link) gets a demo of their own,
    // kept apart from their account; anything else goes home.
    if (request.nextUrl.searchParams.get("peek") !== "1") return go("/");
    const who = await clientAddress();
    if (limitedFor(DEMO_STARTS, who) > 0)
      return new NextResponse("Too many demos from this connection. Try again in a little while.", {
        status: 429,
        headers: NO_STORE,
      });
    recordHit(DEMO_STARTS, who);
    const id = (await peekDemoStudent())?.id ?? startVisitorDemo("America/New_York");
    // ?mode=new (the Demo page's "New-user setup") goes on to the brand-new account; the cookie set here comes along.
    const response = go(request.nextUrl.searchParams.get("mode") === "new" ? "/demo/view?mode=new" : "/");
    response.cookies.set(PEEK_DEMO_COOKIE, id, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: VISITOR_DEMO_COOKIE_MAX_AGE_S,
    });
    return response;
  }
  if (await visitorDemoStudent()) return go("/");

  const who = await clientAddress();
  if (limitedFor(DEMO_STARTS, who) > 0)
    return new NextResponse("Too many demos from this connection. Try again in a little while.", {
      status: 429,
      headers: NO_STORE,
    });
  recordHit(DEMO_STARTS, who);

  const id = startVisitorDemo("America/New_York");
  const response = go("/");
  response.cookies.set(VISITOR_DEMO_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: VISITOR_DEMO_COOKIE_MAX_AGE_S,
  });
  return response;
}
