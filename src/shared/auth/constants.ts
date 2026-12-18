/** Shared by the session code and the proxy (which can't import server-only modules). */

export const SESSION_COOKIE = "ssa_session";
/** Set after the password step for an account with two-step sign-in on: a signed note good for five minutes. */
export const MFA_COOKIE = "ssa_mfa";
export function mfaCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 300,
  };
}

/** Points a signed-out visitor at the demo student they opened from /demo (see src/shared/data/demo.ts). */
export const VISITOR_DEMO_COOKIE = "ssa_visit_demo";

/** The two demos a viewer can switch between: the sample student and a brand-new empty account. */
export const DEMO_FULL_COOKIE = "ssa_demo_full";
export const DEMO_NEW_COOKIE = "ssa_demo_new";

/** Set (readable by the page) once a demo viewer has changed something, so the demo can offer a sign-up. */
export const DEMO_EDITED_COOKIE = "ssa_demo_edited";

/** Points a signed-in student at the demo they chose to look around (see src/shared/data/demo.ts). */
export const PEEK_DEMO_COOKIE = "ssa_peek_demo";

/**
 * "Signed in forever": the longest a browser will keep a cookie (Chrome caps it at 400 days). The
 * proxy sets it again on every visit, so using the app now and then keeps it going indefinitely.
 */
export const SESSION_MAX_AGE_S = 400 * 24 * 60 * 60;

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_S,
  };
}
