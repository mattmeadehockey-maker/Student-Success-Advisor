/**
 * Where a visitor without a session cookie may go. Pure, so the proxy's rule is tested on its own.
 *
 * Public pages open as they are. A signed-out visit to "/" goes to the landing page (/welcome), which explains the app
 * before asking for an account. Every other private page goes to the sign-in form. A visitor holding a demo cookie
 * may open the app's pages: the demo student is checked where the data is read (getCurrentStudent), so a forged
 * cookie gets nothing.
 */

/** The share-card images (/opengraph-image, /twitter-image, maybe with a short hash): link previews fetch them signed out. */
const SHARE_IMAGE = /^\/(?:opengraph|twitter)-image(?:-[a-z0-9]+)?$/;

/** A read-only grades link from Settings → Privacy (/share/<43-character token>); the token in the link is the key. */
/** A tracked link from an email (/e/<send id>): records the click, then sends them on to the page. */
const EMAIL_CLICK = /^\/e\/[0-9a-f-]{36}$/;
const SETUP_PAGE = /^\/(?:institution|school)-setup\/[A-Za-z0-9_-]{43}$/; // an institution IT contact's private setup link (the old /school-setup address still works); the token is the key
/** An institution's join page (/join/<institution id>): the page it sends its students; it shows only its name. */
const JOIN_PAGE = /^\/join\/[A-Za-z0-9_-]{1,80}(?:\/advisor)?$/; // and /join/<institution>/advisor, where an advisor asks to join
const EXPORT_LINK = /^\/export\/[A-Za-z0-9_-]{20,100}$/; // a personal download link from a license-ending email; the token is the key
const SHARE_PAGE = /^\/share\/[A-Za-z0-9_-]{43}$/;

/** Pages open without a session. /verify and /reset-password are opened from emailed links, maybe on another device. */
export const PUBLIC_PATHS: ReadonlySet<string> = new Set([
  "/login",
  "/login/verify", // the second step of two-step sign-in; a signed five-minute cookie from the password step is the key
  "/signup",
  "/healthz",
  "/verify",
  "/forgot-password",
  "/reset-password",
  "/privacy",
  "/terms",
  "/welcome",
  "/babson",
  "/join/administrator", // an Administrator opens the emailed invite here; the code in the link is the key
  "/signin/personal", // "Can't use your school sign-in?": asks for a confirmed personal email
  "/signin/personal/use", // the one-time link from that email; the token is the key
  "/verify-personal", // confirms a personal email from its emailed link
  "/pilot", // a university asks for a pilot; the form emails the site's admins
  "/unsubscribe", // opened from the weekly email; the token in the link is the key
  "/unsubscribe/one-click", // a mail app's own Unsubscribe button POSTs here (RFC 8058); the token is the key
  "/api/webhooks/resend", // Resend reports bounces and spam complaints; the Svix signature is the key
  "/api/visit", // the visit counter on the public pages (src/app/api/visit/route.ts)
  "/sso/start", // school sign-in: finds the school by email domain, then goes to Microsoft
  "/sso/callback", // Microsoft sends the browser back here; state, nonce and the token signature are the key
  "/demo", // opens a read-only demo and sets its cookie (src/app/demo/route.ts)
]);

export type SignedOutRoute = { kind: "allow" } | { kind: "redirect"; to: string };

export function signedOutRoute(pathname: string, hasDemoCookie = false): SignedOutRoute {
  if (
    PUBLIC_PATHS.has(pathname) ||
    SHARE_IMAGE.test(pathname) ||
    SHARE_PAGE.test(pathname) ||
    SETUP_PAGE.test(pathname) ||
    JOIN_PAGE.test(pathname) ||
    EXPORT_LINK.test(pathname) ||
    EMAIL_CLICK.test(pathname) ||
    hasDemoCookie
  )
    return { kind: "allow" };
  if (pathname === "/") return { kind: "redirect", to: "/welcome" };
  return { kind: "redirect", to: "/login" };
}
