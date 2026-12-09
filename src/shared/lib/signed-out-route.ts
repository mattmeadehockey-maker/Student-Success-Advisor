/**
 * Where a visitor without a session cookie may go. Pure, so the proxy's rule is tested on its own.
 *
 * Public pages open as they are. A signed-out visit to "/" goes to the landing page (/welcome), which explains the app
 * before asking for an account. Every other private page goes to the sign-in form. A visitor holding a demo cookie
 * may open the app's pages: the demo student is checked where the data is read (getCurrentStudent), so a forged
 * cookie gets nothing.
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
  "/terms",
  "/welcome",
  "/babson",
  "/unsubscribe", // opened from the weekly email; the token in the link is the key
  "/demo", // opens a read-only demo and sets its cookie (src/app/demo/route.ts)
]);

export type SignedOutRoute = { kind: "allow" } | { kind: "redirect"; to: string };

export function signedOutRoute(pathname: string, hasDemoCookie = false): SignedOutRoute {
  if (PUBLIC_PATHS.has(pathname) || hasDemoCookie) return { kind: "allow" };
  if (pathname === "/") return { kind: "redirect", to: "/welcome" };
  return { kind: "redirect", to: "/login" };
}
