import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, sessionCookieOptions } from "@/shared/auth/constants";
import { canonicalRedirect } from "@/shared/lib/canonical-host";

/** Pages open without a session. /verify and /reset-password are opened from emailed links, maybe on another device. */
const PUBLIC_PATHS = new Set([
  "/login",
  "/signup",
  "/healthz",
  "/verify",
  "/forgot-password",
  "/reset-password",
  "/privacy",
]);

/**
 * Sends anyone without a session cookie to the sign-in page, and renews the cookie on every visit
 * so a signed-in browser stays signed in. This only checks that a cookie exists; whether it is a
 * real session is checked where the data is read (getCurrentStudent).
 */
export function proxy(request: NextRequest) {
  // ssadvisor.fly.dev and www. go to the one public address (APP_URL), before anything else.
  const elsewhere = canonicalRedirect(request.headers.get("host"), request.nextUrl.pathname, request.nextUrl.search);
  if (elsewhere) return NextResponse.redirect(elsewhere, 307);

  const token = request.cookies.get(SESSION_COOKIE)?.value;

  if (!token) {
    if (PUBLIC_PATHS.has(request.nextUrl.pathname)) return NextResponse.next();
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const response = NextResponse.next();
  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  return response;
}

export const config = {
  // Everything except Next's own files and anything with a file extension (icons, images).
  matcher: ["/((?!_next/static|_next/image|.*\\..*).*)"],
};
