import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, VISITOR_DEMO_COOKIE, sessionCookieOptions } from "@/shared/auth/constants";
import { canonicalRedirect } from "@/shared/lib/canonical-host";

import { REF_COOKIE, REF_COOKIE_MAX_AGE_S, parseRef } from "@/shared/auth/ref-code";
import { signedOutRoute } from "@/shared/lib/signed-out-route";

/** Remembers a campus ref code from the link (?ref=finclub) until sign-up. A bad code is ignored. */
function rememberRef(request: NextRequest, response: NextResponse): NextResponse {
  const ref = parseRef(request.nextUrl.searchParams.get("ref"));
  if (ref && request.method === "GET")
    response.cookies.set(REF_COOKIE, ref, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: REF_COOKIE_MAX_AGE_S,
    });
  return response;
}

/**
 * Sends anyone without a session cookie to the sign-in page, and renews the cookie on every visit
 * so a signed-in browser stays signed in. This only checks that a cookie exists; whether it is a
 * real session is checked where the data is read (getCurrentStudent).
 */
export function proxy(request: NextRequest) {
  // ssadvisor.fly.dev and www. go to the one public address (APP_URL), before anything else.
  const elsewhere = canonicalRedirect(request.headers.get("host"), request.nextUrl.pathname, request.nextUrl.search);
  if (elsewhere) return NextResponse.redirect(elsewhere, 307);

  // A shared-grades page is never cached by the browser or a shared cache, signed in or not.
  const noStore = (response: NextResponse) => {
    if (request.nextUrl.pathname.startsWith("/share/")) response.headers.set("Cache-Control", "no-store");
    return response;
  };

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  // Server components can't see the path; the Settings layout needs it to decide what a demo viewer may open.
  const forward = new Headers(request.headers);
  forward.set("x-ssa-path", request.nextUrl.pathname);

  if (!token) {
    const route = signedOutRoute(request.nextUrl.pathname, request.cookies.has(VISITOR_DEMO_COOKIE));
    if (route.kind === "allow")
      return noStore(rememberRef(request, NextResponse.next({ request: { headers: forward } })));
    return NextResponse.redirect(new URL(route.to, request.url));
  }

  const response = NextResponse.next({ request: { headers: forward } });
  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  return noStore(response);
}

export const config = {
  // Everything except Next's own files and anything with a file extension (icons, images).
  matcher: ["/((?!_next/static|_next/image|.*\\..*).*)"],
};
