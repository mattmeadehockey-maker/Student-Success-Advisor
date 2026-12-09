/**
 * Where a visitor without a session cookie may go. Pure, so the proxy's rule is tested on its own.
 *
 * Public pages open as they are. A signed-out visit to "/" goes to the landing page (/welcome), which explains the app
 * before asking for an account. Every other private page goes to the sign-in form.
 */

/** Pages open without a session. /verify and /reset-password are opened from emailed links, maybe on another device. */
export const PUBLIC_PATHS: ReadonlySet<string> = new Set([
  "/login",
  "/signup",
  "/healthz",
  "/verify",
  "/forgot-password",
  "/reset-password",
  "/privacy",
  "/welcome",
  "/babson",
]);

export type SignedOutRoute = { kind: "allow" } | { kind: "redirect"; to: string };

export function signedOutRoute(pathname: string): SignedOutRoute {
  if (PUBLIC_PATHS.has(pathname)) return { kind: "allow" };
  if (pathname === "/") return { kind: "redirect", to: "/welcome" };
  return { kind: "redirect", to: "/login" };
}
